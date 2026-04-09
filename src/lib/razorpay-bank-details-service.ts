/**
 * RazorpayBankDetailsService
 *
 * Handles therapist bank details via RazorpayX Contacts + Fund Accounts APIs.
 *
 * Key design principles:
 *  - No bank details (account number, IFSC) are persisted in our database.
 *  - Only Razorpay reference IDs (contact_id, fund_account_id) are stored.
 *  - Account numbers are ALWAYS masked (last 4 digits only) before returning.
 *  - Sensitive data is NEVER logged.
 *  - Fund accounts are immutable — update = deactivate old + create new.
 */

import { PrismaClient } from '@prisma/client';

// We use `any` for the Razorpay SDK type since its type definitions vary by version.
// The SDK is initialized externally and injected.
type RazorpayInstance = any;

export interface BankDetailsInput {
  /** Account holder name. Razorpay rules: 3–50 chars, allowed: a-z A-Z 0-9 space ' - _ / ( ) . */
  accountHolderName: string;
  /** Bank account number: 9–18 digits. */
  accountNumber: string;
  /** IFSC code: exactly 11 chars, format ABCD0XXXXXX */
  ifscCode: string;
}

export interface BankDetailsResponse {
  contactId: string;               // cont_...
  fundAccountId: string;           // fa_...
  accountHolderName: string;
  accountNumberLast4: string;      // *** MASKED — last 4 digits only, NEVER full number ***
  ifscCode: string;
  bankName?: string;               // Resolved by Razorpay (e.g. "HDFC Bank")
  active: boolean;
  bankVerified: boolean;           // true = FAV completed + account_status=active
  bankRegisteredName?: string;     // Account holder name as returned by the bank via FAV
  favStatus?: string;              // 'created' | 'completed' | 'failed' | null
}

/**
 * Masks an account number to show only the last 4 digits.
 * Razorpay returns FULL account numbers — we must mask before returning to clients.
 */
function maskAccountNumber(accountNumber: string): string {
  if (!accountNumber || accountNumber.length < 4) return '****';
  return accountNumber.slice(-4);
}

export class RazorpayBankDetailsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly razorpay: RazorpayInstance,
  ) {}

  /**
   * Create a RazorpayX Contact + Fund Account for a therapist.
   *
   * Flow:
   *  1. Verify therapist profile exists and has no existing bank details.
   *  2. Fetch User record for contact details (name, email, phone).
   *  3. Create Razorpay Contact (type: "vendor") — idempotent.
   *  4. Immediately persist contactId to DB (safe to keep even if next step fails).
   *  5. Create Razorpay Fund Account linked to the contact.
   *  6. Persist fundAccountId to DB.
   *  7. Return masked response.
   */
  async createBankDetails(
    therapistUserId: number,
    input: BankDetailsInput,
  ): Promise<BankDetailsResponse> {
    // 1. Check profile exists and has no existing active fund account
    const profile = await this.prisma.therapistProfile.findUnique({
      where: { userId: therapistUserId },
      select: { razorpayContactId: true, razorpayFundAccountId: true },
    });

    if (!profile) {
      throw new ServiceError('Therapist profile not found', 404);
    }

    if (profile.razorpayFundAccountId) {
      throw new ServiceError(
        'Bank details already exist. Use PUT to update or DELETE to remove.',
        409,
      );
    }

    // 2. Fetch user details for the Razorpay contact
    const user = await this.prisma.user.findUnique({
      where: { id: therapistUserId },
      select: { firstName: true, lastName: true, email: true, phone: true },
    });

    if (!user) {
      throw new ServiceError('User record not found', 404);
    }

    const contactName = `${user.firstName} ${user.lastName || ''}`.trim();

    // 3. Create or reuse Razorpay Contact
    let contactId = profile.razorpayContactId;

    if (!contactId) {
      const contact = await this.createRazorpayContact(
        therapistUserId,
        contactName,
        user.email,
        user.phone ?? undefined,
      );
      contactId = contact.id as string;

      // 4. Persist contactId immediately — reusable even if fund account creation fails
      await this.prisma.therapistProfile.update({
        where: { userId: therapistUserId },
        data: { razorpayContactId: contactId },
      });
    }

    // 5. Create Razorpay Fund Account
    let fundAccount;
    try {
      fundAccount = await this.createRazorpayFundAccount(
        contactId,
        input.accountHolderName,
        input.ifscCode.toUpperCase(),
        input.accountNumber,
      );
    } catch (err: any) {
      if (err instanceof ServiceError && err.message.includes('inactive contact')) {
        // The contact was deactivated on the Razorpay Dashboard. Recreate it.
        const contact = await this.createRazorpayContact(
          therapistUserId,
          contactName,
          user.email,
          user.phone ?? undefined,
          true // generate new reference ID
        );
        contactId = contact.id as string;
        
        await this.prisma.therapistProfile.update({
          where: { userId: therapistUserId },
          data: { razorpayContactId: contactId },
        });

        // Try again with new contact
        fundAccount = await this.createRazorpayFundAccount(
          contactId,
          input.accountHolderName,
          input.ifscCode.toUpperCase(),
          input.accountNumber,
        );
      } else {
        throw err;
      }
    }

    const fundAccountId = fundAccount.id as string;

    // 6. Persist fundAccountId and reset FAV state
    await this.prisma.therapistProfile.update({
      where: { userId: therapistUserId },
      data: {
        razorpayFundAccountId: fundAccountId,
        razorpayFavId: null,
        bankVerified: false,
        bankRegisteredName: null,
      },
    });

    // 7. Fire-and-forget FAV — does not block the create response
    this.triggerValidation(therapistUserId, fundAccountId).catch((favErr) =>
      console.warn(`[BankDetails] FAV trigger failed for therapist ${therapistUserId}: ${this.safeErrorMessage(favErr)}`),
    );

    // 8. Return masked response — NEVER return the full account number
    return {
      contactId,
      fundAccountId,
      accountHolderName: fundAccount.bank_account?.name ?? input.accountHolderName,
      accountNumberLast4: maskAccountNumber(fundAccount.bank_account?.account_number ?? input.accountNumber),
      ifscCode: fundAccount.bank_account?.ifsc ?? input.ifscCode.toUpperCase(),
      bankName: fundAccount.bank_account?.bank_name,
      active: fundAccount.active ?? true,
      bankVerified: false,
      favStatus: 'created',
    };
  }

  /**
   * Retrieve current bank details for a therapist.
   * Fetches live data from Razorpay using the stored fund_account_id.
   * Returns null if no bank details exist.
   */
  async getBankDetails(therapistUserId: number): Promise<BankDetailsResponse | null> {
    const profile = await this.prisma.therapistProfile.findUnique({
      where: { userId: therapistUserId },
      select: {
        razorpayContactId: true,
        razorpayFundAccountId: true,
        razorpayFavId: true,
        bankVerified: true,
        bankRegisteredName: true,
      },
    });

    if (!profile) {
      throw new ServiceError('Therapist profile not found', 404);
    }

    let fundAccountId = profile.razorpayFundAccountId;
    let contactId = profile.razorpayContactId;

    // Auto-recovery: attempt to recover IDs from Razorpay if missing from DB.
    // Only possible when Razorpay keys are configured.
    if ((!contactId || !fundAccountId) && this.razorpay) {
      try {
        // Step 1: Recover contactId if missing
        if (!contactId) {
          // RazorpayX Contacts API: GET /contacts?reference_id=...
          const contactResp = await this.razorpay.api.get({
            url: `/contacts?reference_id=therapist_${therapistUserId}`,
          });
          const contacts = (contactResp as any)?.items || [];
          if (contacts.length > 0) {
            contactId = contacts[0].id as string;
            await this.prisma.therapistProfile.update({
              where: { userId: therapistUserId },
              data: { razorpayContactId: contactId },
            });
            console.info(`[BankDetails] Auto-recovered contactId=${contactId} for therapist ${therapistUserId}`);
          }
        }

        // Step 2: Recover fundAccountId if missing (and we now have contactId)
        if (!fundAccountId && contactId) {
          // RazorpayX Fund Accounts API: GET /fund_accounts?contact_id=...
          const fundResp = await this.razorpay.api.get({
            url: `/fund_accounts?contact_id=${contactId}`,
          });
          const items = (fundResp as any)?.items || [];
          // Prefer active account; fallback to most recent if all inactive
          const activeAccount = items.find((fa: any) => fa.active) || items[0];

          if (activeAccount) {
            fundAccountId = activeAccount.id as string;
            await this.prisma.therapistProfile.update({
              where: { userId: therapistUserId },
              data: { razorpayFundAccountId: fundAccountId },
            });
            console.info(`[BankDetails] Auto-recovered fundAccountId=${fundAccountId} for therapist ${therapistUserId}`);
          }
        }
      } catch (recoveryErr: any) {
        // Log but don't throw — fall through to null return below
        console.error(
          `[BankDetails] Auto-recovery failed for therapist ${therapistUserId}: ${this.safeErrorMessage(recoveryErr)}`,
        );
      }
    }

    if (!fundAccountId) {
      // No fund account on record — therapist has not added bank details yet.
      // Also covers the case where Razorpay keys are absent and recovery is impossible.
      return null;
    }

    // If Razorpay keys are missing, fall back to DB state immediately.
    // This handles environments without live Razorpay credentials (e.g. staging).
    if (!this.razorpay) {
      console.warn(`[BankDetails] Razorpay keys missing — returning DB state for therapist ${therapistUserId}`);
      return {
        contactId: contactId || '',
        fundAccountId: fundAccountId,
        accountHolderName: profile.bankRegisteredName || 'Verified Account',
        accountNumberLast4: '****', // We don't have the full number to mask
        ifscCode: '',
        active: true,
        bankVerified: profile.bankVerified ?? false,
        bankRegisteredName: profile.bankRegisteredName ?? undefined,
        favStatus: profile.bankVerified ? 'completed' : 'created',
      };
    }

    let fundAccount: any;
    try {
      // ✅ Correct API: GET /fund_accounts/{id}
      fundAccount = await this.razorpay.api.get({
        url: `/fund_accounts/${fundAccountId}`,
      });
    } catch (err: any) {
      // If Razorpay says the fund account doesn't exist, clear stale ID from DB
      const is404 = err?.statusCode === 404 || err?.error?.code === 'BAD_REQUEST_ERROR';
      if (is404) {
        console.warn(`[BankDetails] Fund account ${fundAccountId} not found on Razorpay — clearing stale DB reference for therapist ${therapistUserId}`);
        await this.prisma.therapistProfile.update({
          where: { userId: therapistUserId },
          data: { razorpayFundAccountId: null },
        });
        return null;
      }
      throw new ServiceError(
        `Failed to fetch bank details from Razorpay: ${this.safeErrorMessage(err)}`,
        502,
      );
    }

    // Lazy-check FAV status if still "created" (pending)
    let favStatus: string | undefined = profile.razorpayFavId
      ? (profile.bankVerified ? 'completed' : 'created')
      : undefined;

    if (profile.razorpayFavId && !profile.bankVerified) {
      // Check if Razorpay has completed the validation since we last checked
      try {
        const favResult = await this.checkValidationStatus(therapistUserId, profile.razorpayFavId);
        favStatus = favResult;
      } catch (favErr: any) {
        // Non-fatal — return cached state
        console.warn(`[BankDetails] FAV status check failed for therapist ${therapistUserId}: ${this.safeErrorMessage(favErr)}`);
      }
    }

    return {
      contactId: contactId ?? (fundAccount.contact_id as string),
      fundAccountId: fundAccountId,
      accountHolderName: fundAccount.bank_account?.name ?? '',
      accountNumberLast4: maskAccountNumber(fundAccount.bank_account?.account_number ?? ''),
      ifscCode: fundAccount.bank_account?.ifsc ?? '',
      bankName: fundAccount.bank_account?.bank_name,
      active: fundAccount.active ?? true,
      bankVerified: profile.bankVerified ?? false,
      bankRegisteredName: profile.bankRegisteredName ?? undefined,
      favStatus,
    };
  }

  /**
   * Update bank details.
   *
   * Since fund accounts are IMMUTABLE in Razorpay, this:
   *  1. Deactivates the existing fund account via PATCH.
   *  2. Creates a new fund account under the SAME contact.
   *  3. Updates the stored fund_account_id.
   */
  async updateBankDetails(
    therapistUserId: number,
    input: BankDetailsInput,
  ): Promise<BankDetailsResponse> {
    const profile = await this.prisma.therapistProfile.findUnique({
      where: { userId: therapistUserId },
      select: { razorpayContactId: true, razorpayFundAccountId: true },
    });

    if (!profile) {
      throw new ServiceError('Therapist profile not found', 404);
    }

    if (!profile.razorpayFundAccountId || !profile.razorpayContactId) {
      throw new ServiceError(
        'No existing bank details found. Use POST to add bank details first.',
        404,
      );
    }

    // 1. Deactivate the current fund account
    try {
      await this.deactivateFundAccount(profile.razorpayFundAccountId);
    } catch (err: any) {
      // If already inactive or not found, continue with creating the new one
      if (err?.statusCode !== 404) {
        throw new ServiceError(
          `Failed to deactivate existing fund account: ${this.safeErrorMessage(err)}`,
          502,
        );
      }
    }

    // 2. Create new fund account under the same contact
    let contactId = profile.razorpayContactId;
    let fundAccount;
    
    try {
      fundAccount = await this.createRazorpayFundAccount(
        contactId,
        input.accountHolderName,
        input.ifscCode.toUpperCase(),
        input.accountNumber,
      );
    } catch (err: any) {
      if (err instanceof ServiceError && err.message.includes('inactive contact')) {
        // Fetch user data to recreate contact
        const user = await this.prisma.user.findUnique({
          where: { id: therapistUserId },
          select: { firstName: true, lastName: true, email: true, phone: true },
        });

        if (!user) {
          throw new ServiceError('User record not found', 404);
        }

        const contactName = `${user.firstName} ${user.lastName || ''}`.trim();
        const contact = await this.createRazorpayContact(
          therapistUserId,
          contactName,
          user.email,
          user.phone ?? undefined,
          true // generate new reference ID
        );
        contactId = contact.id as string;

        await this.prisma.therapistProfile.update({
          where: { userId: therapistUserId },
          data: { razorpayContactId: contactId },
        });

        fundAccount = await this.createRazorpayFundAccount(
          contactId,
          input.accountHolderName,
          input.ifscCode.toUpperCase(),
          input.accountNumber,
        );
      } else {
        throw err;
      }
    }

    const newFundAccountId = fundAccount.id as string;

    // 3. Update DB with new fund_account_id and reset FAV state
    await this.prisma.therapistProfile.update({
      where: { userId: therapistUserId },
      data: {
        razorpayFundAccountId: newFundAccountId,
        razorpayFavId: null,
        bankVerified: false,
        bankRegisteredName: null,
      },
    });

    // 4. Fire-and-forget FAV for the new fund account
    this.triggerValidation(therapistUserId, newFundAccountId).catch((favErr) =>
      console.warn(`[BankDetails] FAV trigger failed for therapist ${therapistUserId}: ${this.safeErrorMessage(favErr)}`),
    );

    return {
      contactId: profile.razorpayContactId,
      fundAccountId: newFundAccountId,
      accountHolderName: fundAccount.bank_account?.name ?? input.accountHolderName,
      accountNumberLast4: maskAccountNumber(fundAccount.bank_account?.account_number ?? input.accountNumber),
      ifscCode: fundAccount.bank_account?.ifsc ?? input.ifscCode.toUpperCase(),
      bankName: fundAccount.bank_account?.bank_name,
      active: fundAccount.active ?? true,
      bankVerified: false,
      favStatus: 'created',
    };
  }

  /**
   * Delete (deactivate) bank details.
   *
   * Deactivates the fund account on Razorpay and clears the reference from DB.
   * The contactId is KEPT — it can be reused when new bank details are added.
   */
  async deleteBankDetails(therapistUserId: number): Promise<void> {
    const profile = await this.prisma.therapistProfile.findUnique({
      where: { userId: therapistUserId },
      select: { razorpayFundAccountId: true },
    });

    if (!profile) {
      throw new ServiceError('Therapist profile not found', 404);
    }

    if (!profile.razorpayFundAccountId) {
      throw new ServiceError('No bank details found to delete.', 404);
    }

    // Deactivate on Razorpay (fund accounts cannot be deleted — only deactivated)
    try {
      await this.deactivateFundAccount(profile.razorpayFundAccountId);
    } catch (err: any) {
      // If Razorpay says 404, proceed with clearing DB anyway (stale reference)
      if (err?.statusCode !== 404) {
        throw new ServiceError(
          `Failed to deactivate fund account on Razorpay: ${this.safeErrorMessage(err)}`,
          502,
        );
      }
    }

    // Clear fund_account_id and all FAV state from DB — keep contact_id for future reuse
    await this.prisma.therapistProfile.update({
      where: { userId: therapistUserId },
      data: {
        razorpayFundAccountId: null,
        razorpayFavId: null,
        bankVerified: false,
        bankRegisteredName: null,
      },
    });
  }

  // ─────────────────────────────────────────────
  // Fund Account Validation (FAV)
  // ─────────────────────────────────────────────

  /**
   * Triggers a Fund Account Validation (FAV) for the given fund account.
   * Uses the RazorpayX account_number (Customer Identifier) from env vars.
   *
   * This is fire-and-forget — callers must not await this for create/update flows.
   * The FAV result is async; call checkValidationStatus() to poll the result.
   */
  async triggerValidation(therapistUserId: number, fundAccountId: string): Promise<string> {
    const accountNumber = process.env.RAZORPAY_ACCOUNT_NUMBER;
    if (!accountNumber) {
      throw new ServiceError('RAZORPAY_ACCOUNT_NUMBER env var not set — cannot trigger FAV', 500);
    }

    const favResp = await this.razorpay.api.post({
      url: '/fund_accounts/validations',
      data: {
        account_number: accountNumber,
        fund_account: { id: fundAccountId },
        amount: 100,       // ₹1 in paise
        currency: 'INR',
        notes: {
          therapist_id: String(therapistUserId),
          platform: 'mindhelpbyus',
        },
      },
    });

    const favId = (favResp as any).id as string;

    // Persist FAV ID immediately so we can poll it later
    await this.prisma.therapistProfile.update({
      where: { userId: therapistUserId },
      data: { razorpayFavId: favId },
    });

    console.info(`[BankDetails] FAV triggered: favId=${favId} for therapist ${therapistUserId}`);
    return favId;
  }

  /**
   * Polls the FAV result from Razorpay and updates the DB accordingly.
   * Returns the FAV status: 'created' | 'completed' | 'failed'.
   */
  async checkValidationStatus(therapistUserId: number, favId: string): Promise<string> {
    const favResp = await this.razorpay.api.get({
      url: `/fund_accounts/validations/${favId}`,
    });

    const status = (favResp as any).status as string;          // 'created' | 'completed' | 'failed'
    const results = (favResp as any).results ?? {};
    const accountStatus = results.account_status as string;    // 'active' | 'invalid'
    const registeredName = results.registered_name as string;  // e.g. "PRIYA SHARMA"

    if (status === 'completed' && accountStatus === 'active') {
      await this.prisma.therapistProfile.update({
        where: { userId: therapistUserId },
        data: { bankVerified: true, bankRegisteredName: registeredName || null },
      });
      console.info(`[BankDetails] FAV completed ✔ for therapist ${therapistUserId}, registeredName=${registeredName}`);
    } else if (status === 'failed' || (status === 'completed' && accountStatus !== 'active')) {
      await this.prisma.therapistProfile.update({
        where: { userId: therapistUserId },
        data: { bankVerified: false, bankRegisteredName: null },
      });
      console.warn(`[BankDetails] FAV failed/invalid for therapist ${therapistUserId}: status=${status} accountStatus=${accountStatus}`);
    }
    // If 'created', do nothing — still pending

    return status;
  }

  // ─────────────────────────────────────────────
  // Private helpers
  // ─────────────────────────────────────────────

  private async createRazorpayContact(
    therapistUserId: number,
    name: string,
    email: string,
    phone?: string,
    generateNewReference: boolean = false,
  ): Promise<any> {
    try {
      const referenceId = generateNewReference 
        ? `therapist_${therapistUserId}_${Date.now()}` 
        : `therapist_${therapistUserId}`;
        
      return await this.razorpay.api.post({
        url: '/contacts',
        data: {
          name,
          email,
          ...(phone ? { contact: phone } : {}),
          type: 'vendor',                        // Therapists are service providers (vendors)
          reference_id: referenceId, // Stable identifier — max 40 chars
          notes: {
            platform: 'mindhelpbyus',
            entity_type: 'therapist',
          },
        }
      });
    } catch (err: any) {
      throw new ServiceError(
        `Failed to create Razorpay contact: ${this.safeErrorMessage(err)}`,
        502,
      );
    }
  }

  private async createRazorpayFundAccount(
    contactId: string,
    name: string,
    ifsc: string,
    accountNumber: string,
  ): Promise<any> {
    try {
      // ✅ Use razorpay.api.post directly — razorpay.fundAccount.create() uses
      // customer_id in its SDK signature but RazorpayX requires contact_id.
      // Calling via api.post ensures the payload reaches Razorpay unmodified.
      return await this.razorpay.api.post({
        url: '/fund_accounts',
        data: {
          contact_id: contactId,
          account_type: 'bank_account',
          bank_account: {
            name,
            ifsc,
            account_number: accountNumber,
          },
        },
      });
    } catch (err: any) {
      throw new ServiceError(
        `Failed to create Razorpay fund account: ${this.safeErrorMessage(err)}`,
        502,
      );
    }
  }

  /**
   * Deactivates a fund account on Razorpay.
   * Uses razorpay.request() since the SDK lacks a dedicated deactivate helper.
   */
  private async deactivateFundAccount(fundAccountId: string): Promise<void> {
    try {
      await this.razorpay.api.patch({
        url: `/fund_accounts/${fundAccountId}`,
        data: { active: false },
      });
    } catch (err: any) {
      throw err; // Re-throw raw — callers decide how to handle
    }
  }

  /**
   * Extracts a safe (non-sensitive) error message from a Razorpay SDK error.
   * Never includes user-supplied data (account numbers, etc.) in the message.
   */
  private safeErrorMessage(err: any): string {
    if (err?.error?.description) return err.error.description;
    if (err?.message) return err.message;
    return 'Unknown Razorpay error';
  }
}

/**
 * Typed service error with HTTP status code.
 */
export class ServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

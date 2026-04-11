# Chat Fixes — Implementation Plan

**Scope:** Client app (`community-app`) + Therapist app (`therapistApp`)  
**Date:** 2026-04-10

---

## Current State Audit

| # | Feature | Client App | Therapist App | Root Cause |
|---|---------|-----------|--------------|------------|
| 1 | Home page unread count | ✅ Working (`home_page.dart:2688`) | N/A | — |
| 2 | Chat list: unread badge | ✅ Working | ✅ Working | — |
| 3 | Chat list: latest message preview | ✅ Working (with `_sanitizePreview`) | ✅ Working | — |
| 4 | Bottom nav badge | ✅ Working | ✅ Working | — |
| 5 | Mark as read removes indicators | ⚠️ Local only | ⚠️ Local only | No backend API call — `markConversationAsRead()` only resets in-memory state; DynamoDB `unreadCount` never updated, so counts reappear on next load |
| 6 | Single tick (sent) | ✅ `✓` shown | ✅ Shown | — |
| 7 | Double tick (read) | ❌ Missing | ❌ Missing | No `read` status in `MessageStatus` enum; `delivered` = AppSync receipt, not user-read |
| 8 | Homework card rendering | ❌ Shows raw JSON | ✅ Correct | Message arrives with `type: 'text'` instead of `type: 'homework'` from backend, so card dispatch never triggers |
| 9 | sessionSummary / rebook / resource cards | ✅ Cards exist | ❌ Falls through to plain bubble | Therapist `_buildMessageBubble()` has no case for these 3 types |
| 10 | Document download | ❌ TODO stub | ❌ TODO stub | `_openDocument()` is unimplemented in both; `url_launcher` already in pubspec |

---

## Fix 1 — Mark as Read: Persist to Backend

**Files:**
- `backend-initial/src/lambdas/chat-messages/index.js`
- `community-app/lib/providers/chat_provider.dart`
- `therapistApp/lib/providers/chat_provider.dart`

### 1a. Backend — Add PATCH endpoint

Add a new route to the chat-messages Lambda:

```
PATCH /chat/conversations/{conversationId}/read
Body: { userId: string }
```

Handler logic:
1. Look up the `UserConversationMappings` record for `(userId, conversationId)`.
2. Update `unreadCount = 0` on that record.
3. Return `200 { success: true }`.

Keep it scoped to the calling user's mapping — never touch the other participant's unread count.

```js
// In chat-messages/index.js — add to route switch
case 'PATCH /chat/conversations/{conversationId}/read': {
  const { conversationId } = event.pathParameters;
  const { userId } = JSON.parse(event.body || '{}');
  if (!userId) return { statusCode: 400, body: JSON.stringify({ error: 'userId required' }) };

  await dynamoDB.update({
    TableName: process.env.USER_CONVERSATION_MAPPINGS_TABLE,
    Key: { userId, conversationId },
    UpdateExpression: 'SET unreadCount = :zero',
    ExpressionAttributeValues: { ':zero': 0 },
  }).promise();

  return { statusCode: 200, body: JSON.stringify({ success: true }) };
}
```

Add the route to the CDK API Gateway resource in the stack that hosts this Lambda.

### 1b. Frontend — Call the endpoint

In both apps' `chat_provider.dart`, update `markConversationAsRead()`:

```dart
Future<void> markConversationAsRead(String conversationId) async {
  final conversation = getConversation(conversationId);
  if (conversation == null || conversation.unreadCount == 0) return;

  // 1. Update local state immediately (optimistic)
  _updateConversation(conversation.copyWith(unreadCount: 0));
  notifyListeners();

  // 2. Persist to backend (best-effort — don't block UI)
  try {
    final userId = await _authService.getCurrentUserId();
    await _chatService.markConversationRead(conversationId, userId);
  } catch (e) {
    debugPrint('⚠️ markConversationAsRead backend call failed: $e');
    // Do NOT revert local state — stale server count will correct on next load
  }
}
```

Add `markConversationRead()` to `ChatService`:

```dart
Future<void> markConversationRead(String conversationId, String userId) async {
  await _apiClient.patch(
    '/chat/conversations/$conversationId/read',
    body: {'userId': userId},
  );
}
```

---

## Fix 2 — Read Receipts (Single tick = sent, Double tick = read)

**Files:**
- `community-app/lib/models/message.dart`
- `therapistApp/lib/models/message.dart`
- `community-app/lib/pages/chat_page.dart` (`_buildMessageStatusIndicator`)
- `therapistApp/lib/pages/chat_page.dart` (`_buildMessageStatusIndicator`)
- `community-app/lib/providers/chat_provider.dart`
- `therapistApp/lib/providers/chat_provider.dart`

### 2a. Add `read` to MessageStatus enum

```dart
// message.dart
enum MessageStatus {
  pending,
  sent,
  delivered,
  read,    // ← add
  failed,
}
```

Update `_messageStatusFromString` / `_messageStatusToString` to handle `'read'`.

### 2b. Update tick indicator UI

Replace the text `'✓'` / `'✓✓'` with icon-based ticks in `_buildMessageStatusIndicator()`:

```dart
Widget _buildMessageStatusIndicator(Message message) {
  if (!message.isFromCurrentUser) return const SizedBox.shrink();

  switch (message.status) {
    case MessageStatus.pending:
      // ... existing spinner / queued logic unchanged
    case MessageStatus.sent:
      return Icon(Icons.check, size: 14, color: ManamColors.stone);
    case MessageStatus.delivered:
      return _doubleTick(color: ManamColors.stone);
    case MessageStatus.read:
      return _doubleTick(color: ManamColors.terra); // blue-ish / brand color
    case MessageStatus.failed:
      // ... existing retry logic unchanged
  }
}

Widget _doubleTick({required Color color}) {
  return SizedBox(
    width: 20,
    child: Stack(
      children: [
        Positioned(left: 0, child: Icon(Icons.check, size: 14, color: color)),
        Positioned(left: 6, child: Icon(Icons.check, size: 14, color: color)),
      ],
    ),
  );
}
```

### 2c. Upgrade `delivered` → `read` when the other party opens the chat

**Mechanism:** When User B opens the chat, the frontend publishes a lightweight AppSync "read receipt" event on the same channel. User A's subscription picks it up and updates affected messages to `read`.

**Event payload convention** (no backend change needed — AppSync passes it through):
```json
{
  "type": "read_receipt",
  "conversationId": "...",
  "readerId": "...",
  "readAt": "ISO timestamp"
}
```

**In `chat_page.dart` `_initializeChat()`** — after marking read, publish receipt:
```dart
_chatProvider?.publishReadReceipt(widget.conversationId);
```

**In `ChatProvider.subscribeToConversation()`** — when event type is `read_receipt`:
```dart
if (message.type == MessageType.readReceipt /* or check event json */) {
  _markMessagesAsRead(conversationId, message.senderId);
  return;
}
```

**`_markMessagesAsRead()`** in ChatProvider:
```dart
void _markMessagesAsRead(String conversationId, String readerId) {
  final msgs = _messageCache[conversationId];
  if (msgs == null) return;
  _messageCache[conversationId] = msgs.map((m) {
    if (m.isFromCurrentUser && m.status != MessageStatus.read) {
      return m.copyWith(status: MessageStatus.read);
    }
    return m;
  }).toList();
  notifyListeners();
}
```

> **Note:** `readReceipt` does not need to be persisted to DynamoDB — it is a transient real-time signal. On reload, messages loaded from the server will remain at `delivered` status unless the backend is extended to store `readAt`. That is acceptable for now.

---

## Fix 3 — Homework Card Showing Raw JSON (Client App)

**Root cause:** The backend sends the homework notification message with `messageType: 'text'` instead of `messageType: 'homework'`. The card dispatch in `_buildMessageBubble()` checks `message.type == MessageType.homework`, which never matches.

**Files:**
- `community-app/lib/providers/chat_provider.dart` (message parsing)
- OR `community-app/lib/models/message.dart` (fromJson)

### 3a. Fix at source — verify backend message type

Check the Lambda/service that sends homework chat notifications (search for where `homework` messages are published to AppSync). Ensure it sets `"type": "homework"` (not `"text"`) in the published payload.

Likely location: `backend-initial/src/lambdas/homework-*/index.js` or wherever a chat message is constructed and published for homework events. Change:
```js
type: 'text',    // ← wrong
```
to:
```js
type: 'homework',
```

### 3b. Client-side fallback (defensive)

In `ChatProvider` or `Message.fromJson`, add a heuristic: if `type == 'text'` and `content` is valid JSON with a `title` key, override type to `homework`:

```dart
// In Message.fromJson, after parsing type:
if (type == MessageType.text) {
  final trimmed = json['content'].toString().trimLeft();
  if (trimmed.startsWith('{')) {
    try {
      final decoded = jsonDecode(trimmed) as Map<String, dynamic>;
      if (decoded.containsKey('title') && decoded.containsKey('dueDate')) {
        type = MessageType.homework;
      } else if (decoded.containsKey('amount')) {
        type = MessageType.payment;
      } else if (decoded.containsKey('appointmentId') && decoded.containsKey('startTime')) {
        type = MessageType.appointment;
      }
    } catch (_) {}
  }
}
```

This fallback ensures existing messages in DynamoDB that were stored with wrong type still render correctly.

---

## Fix 4 — Missing Cards in Therapist App (sessionSummary, rebook, resource)

**File:** `therapistApp/lib/pages/chat_page.dart` — `_buildMessageBubble()`

The therapist's `_buildMessageBubble()` handles: `homework`, `payment`, `appointment`, `intake`/`questionnaire`. It is missing `sessionSummary`, `rebook`, `resource` — these fall through to a plain text bubble, showing raw pipe-delimited content like `"2024-01-15|Anxiety · Sleep · Mood"`.

### 4a. Add the three missing cases

Copy the card widgets from the client app into the therapist app's card directory, or port the inline implementations. Since these card types are sent *to* the client (the therapist creates them), the therapist app renders them as read-only confirmation bubbles.

**`sessionSummary`** — therapist app can show a simpler read-only version:
```dart
if (message.type == MessageType.sessionSummary) {
  return Padding(
    padding: EdgeInsets.only(bottom: context.rs(8)),
    child: _buildSessionSummaryCard(message),   // port from client app
  );
}
```

Copy `_buildSessionSummaryCard`, `_buildRebookCard`, `_buildResourceCard` inline methods from `community-app/lib/pages/chat_page.dart` into the therapist `chat_page.dart`, adjusting color tokens (`ManamColors` → `BuddyTokens`).

### 4b. Add missing MessageTypes to therapist message model

Verify `therapistApp/lib/models/message.dart` has `sessionSummary`, `rebook`, `resource` in its `MessageType` enum and `_messageTypeFromString()` switch. If missing, add them (they exist in the client app's model).

---

## Fix 5 — Document Download / Open

**Files:**
- `community-app/lib/pages/chat_page.dart` — `_openDocument()` (line 1213)
- `therapistApp/lib/pages/chat_page.dart` — `_openDocument()` (line 895)

Both are TODO stubs. `url_launcher` is already in both `pubspec.yaml` files.

### 5a. Add `open_filex` dependency (both apps)

`url_launcher` can open URLs but cannot open downloaded files directly on device. Add `open_filex` for local file opening after download, and `dio` for download progress.

```yaml
# pubspec.yaml (both apps)
dependencies:
  open_filex: ^4.3.4
  dio: ^5.4.0
```

### 5b. Implement `_openDocument()`

```dart
void _openDocument(Attachment attachment) async {
  final url = attachment.url;
  if (url.isEmpty) return;

  // For S3 signed URLs or public URLs — download then open
  try {
    setState(() => _isDownloadingDoc = true);

    final dir = await getTemporaryDirectory();
    final fileName = attachment.fileName.isNotEmpty
        ? attachment.fileName
        : 'document_${DateTime.now().millisecondsSinceEpoch}';
    final filePath = '${dir.path}/$fileName';

    // Download
    final dio = Dio();
    await dio.download(url, filePath, onReceiveProgress: (received, total) {
      if (total != -1) {
        debugPrint('Download: ${(received / total * 100).toStringAsFixed(0)}%');
      }
    });

    // Open with native viewer
    final result = await OpenFilex.open(filePath);
    if (result.type != ResultType.done) {
      // Fallback: open URL in browser
      final uri = Uri.parse(url);
      if (await canLaunchUrl(uri)) await launchUrl(uri);
    }
  } catch (e) {
    _showError('Could not open document: ${e.toString()}');
  } finally {
    if (mounted) setState(() => _isDownloadingDoc = false);
  }
}
```

Add `bool _isDownloadingDoc = false` to state and show a progress indicator on the document attachment widget while downloading:

```dart
// In document attachment widget, wrap the Row with a Stack and overlay:
if (_isDownloadingDoc)
  Positioned.fill(
    child: Container(
      color: Colors.black12,
      child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
    ),
  ),
```

> **iOS Info.plist:** No additional keys needed since we're using `OpenFilex` which uses `UIDocumentInteractionController`. Ensure `LSSupportsOpeningDocumentsInPlace = YES` if not already set.

> **Android:** Ensure `FileProvider` is configured (required for `open_filex` to share temporary files).

---

## Fix 6 — Chat List: Verify Last Message Preview for All Card Types

**Files:**
- `community-app/lib/pages/chat_list_page.dart` — `_sanitizePreview()` (line 31)
- `therapistApp/lib/pages/messages_page.dart` — check if equivalent exists

The client app's `_sanitizePreview()` already handles JSON blobs and maps them to human-readable labels. Verify the therapist app has equivalent logic. If not, copy the method.

**Expand the mapping** to cover `sessionSummary` and `resource` blobs:

```dart
if (lower.contains('"themes"') || lower.contains('"summary"')) {
  return '📋 Session summary';
}
if (lower.contains('"resource"') || lower.contains('"url"') && lower.contains('"title"')) {
  return '📎 Resource shared';
}
```

---

## Implementation Order

| Step | Work | App | Effort |
|------|------|-----|--------|
| 1 | Fix homework message type at backend source | Backend | Small |
| 2 | Add client-side JSON type heuristic fallback | Both | Small |
| 3 | Add `PATCH .../read` backend endpoint + CDK route | Backend | Small |
| 4 | Update `markConversationAsRead()` to call API | Both | Small |
| 5 | Add `read` to `MessageStatus` enum | Both | Trivial |
| 6 | Update `_buildMessageStatusIndicator` with icon ticks + read state | Both | Small |
| 7 | Implement read receipt AppSync event (publish + handle) | Both | Medium |
| 8 | Add sessionSummary/rebook/resource card rendering to therapist app | Therapist | Medium |
| 9 | Implement `_openDocument()` with download + open | Both | Medium |
| 10 | Add `open_filex` + `dio` deps, configure FileProvider (Android) | Both | Small |

---

## What is Already Working (No Changes Needed)

- Home page quick tile shows unread count — `home_page.dart:2688`
- Chat list unread badge (terra circle with count) — `chat_list_page.dart:556`
- Chat list bold name + terra timestamp when unread — `chat_list_page.dart:515`
- Bottom nav badge on Chat tab — both apps
- `markConversationAsRead()` called on list tap and on chat page open (optimistic local reset works fine for the session)
- `HomeworkChatCard._parse()` handles both JSON and legacy pipe-delimited format
- Sent/pending/failed status indicators already present

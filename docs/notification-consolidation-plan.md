# Notification Consolidation Plan
## Remove In-App Banners — Consolidate to Chat + System Push Only

**Date:** 2026-04-09
**Scope:** Therapist App, Community App, Backend (backend-initial)

---

## Current Architecture

### Therapist App — Active Notification Channels

| Channel | Files | Behaviour |
|---------|-------|-----------|
| In-app banner | `lib/widgets/in_app_notification_banner.dart`, `lib/widgets/animations/animated_notification_banner.dart` | Slides in from top, auto-dismisses after 5s, swipe-to-dismiss |
| Notifications feed | `lib/pages/notifications_page.dart`, `lib/services/notification_storage_service.dart` | Historical log, 30-day retention, max 100 items in SharedPreferences |
| Chat card messages | `lib/services/chat_message_notifier.dart` | Structured JSON cards for homework, payments, appointments, intake forms — delivered into chat thread |
| System push | `lib/services/push_notification_service.dart` + `notification-handler` Lambda | FCM/APNs via AWS Pinpoint, badge counts, sound/vibration |

### Backend — Notification Infrastructure

| Component | Purpose |
|-----------|---------|
| AppSync Events API | Real-time pub/sub: `chat/conv-{id}` (chat) and `notifications/message` (in-app events) |
| AWS Pinpoint | Push delivery to device tokens (APNS + GCM) |
| AWS SES | Email (welcome, payment confirmation, booking) |
| Meta Graph API | WhatsApp delivery |
| REST Lambda `/notifications/send` | Multi-channel orchestration — email, WhatsApp, SMS, push |
| DynamoDB | ChatMessagesTable, DeviceTokensTable, NotificationDeliveriesTable, ConversationsTable |

---

## Goal

```
BEFORE                          AFTER
──────────────────────────────  ──────────────────────────────
In-app banner          ──────►  REMOVED
Notifications feed     ──────►  REMOVED
Chat card messages     ──────►  Chat (primary in-app delivery)
System push (FCM/APNs) ──────►  System push only (background/closed)
Email / WhatsApp       ──────►  Unchanged (external comms)
```

**Rule:** App is **open** → deliver via **chat message card**.
App is **backgrounded or closed** → deliver via **system push** only.

---

## Notification Decision Matrix (Post-Implementation)

| Event | App Open | App Closed / Background |
|-------|----------|------------------------|
| New chat message | Chat thread update | System push |
| Appointment booking | Chat card in session thread | System push |
| Appointment reminder | Chat card | System push |
| Video session start | Chat card with Join CTA | System push |
| Payment confirmation | Chat card | System push |
| System alert | Chat card (system thread) | System push |

---

## Phase 1 — Therapist App: Remove In-App Banner

### Delete

- `lib/widgets/in_app_notification_banner.dart`
- `lib/widgets/animations/animated_notification_banner.dart`

### Modify

**`lib/services/notification_router.dart`**
- Remove the branch that dispatches to `InAppNotificationBanner`
- Remove foreground/banner display logic
- Keep: deduplication (500-ID set), active-screen suppression, routing to `ChatMessageNotifier`

**`lib/services/notification_manager.dart`** (1,060 lines — largest change)
- Remove all in-app banner display calls
- Remove badge/overlay logic tied to banners
- Retain: FCM token registration, push permission handling, badge count, sound/vibration settings

**`lib/models/notification_preferences.dart`**
- Remove `inAppEnabled` flag
- Keep: `pushEnabled`, `soundEnabled`, `vibrationEnabled`

**`lib/services/notification_storage_service.dart`**
- Delete — local SharedPreferences notification log is no longer needed

---

## Phase 2 — Therapist App: Remove Notifications Feed Page

### Delete

- `lib/pages/notifications_page.dart`
- `lib/models/app_notification.dart` (feed-specific model, distinct from FCM push model)
- `lib/services/notification_storage_service.dart` (if not removed in Phase 1)

### Modify

- **Navigation/routing files** — remove all routes pointing to `notifications_page.dart`
- **App bar / bottom nav** — remove notification bell icon or badge counter

> **Note:** Chat thread IS the notification history. The `/messages` route replaces the feed entirely — no data migration needed.

---

## Phase 3 — Therapist App: Route All Events Through Chat

`lib/services/chat_message_notifier.dart` already handles:
- Homework assignments
- Payment confirmations
- Appointment bookings / cancellations
- Intake form requests

**Extend** to cover remaining event types currently routed to the banner:

| Event Type | Current | Change |
|-----------|---------|--------|
| `videoSessionStarted` | Banner | Chat card with "Join Session" CTA |
| `appointmentReminder` | Banner | Chat card |
| Any other `AppNotificationEvent` type | Banner | Chat card |

**`lib/models/app_notification_event.dart`**
- Audit all factory constructors
- Every `AppNotificationEvent` type must have a corresponding chat card handler in `ChatMessageNotifier`
- Remove banner-specific fields (icon, color, slideDirection) from the model

---

## Phase 4 — Backend: Consolidate AppSync Event Channels

### Current State

Backend publishes to two separate AppSync channels:
- `chat/conv-{id}` — chat messages
- `notifications/message` — real-time in-app notification events

### Change

Eliminate the `notifications/message` channel. All real-time events currently published there must instead arrive as structured chat card messages in `chat/conv-{id}`.

**`src/lambdas/notification-handler/index.js`**
- Remove: AppSync publish to `notifications/` channel
- Retain: Pinpoint push delivery (system push, background/closed app)
- Retain: logging to `NotificationDeliveriesTable`

**`src/lambdas/chat-handler/index.js`**
- No structural change — already persists cards to `ChatMessagesTable`

**`infrastructure/lib/community-stack.ts`**
- Remove `PushNotificationEventsTopic` SNS topic if solely used for in-app delivery
- Retain: Pinpoint app, `DeviceTokensTable`, `UserEndpointsTable`, `NotificationDeliveriesTable`

**Frontend — AppSync subscription cleanup**
- Unsubscribe from `notifications/` channel to remove orphaned listeners
- Confirm frontend only subscribes to `chat/conv-{id}`

---

## Phase 5 — Community App: Apply Same Pattern

The community app shares all backend infrastructure. Frontend changes mirror the therapist app.

### Steps

1. Locate and delete community app's equivalent of `in_app_notification_banner.dart`
2. Locate and delete the notification feed page; remove route and nav entry
3. Verify community app's `chat_message_notifier` equivalent covers all event types
4. Confirm the community app subscribes to `chat/conv-{id}` only (not `notifications/` channel)
5. Retain system push (FCM/APNs) for background delivery

> **Pre-requisite:** Run a full audit of the community app codebase before executing this phase.
> Search for: `*banner*`, `*notification_page*`, `*notification_storage*`, `*notification_router*`

---

## Phase 6 — Cleanup

| Item | Action |
|------|--------|
| `lib/config/notification_routes.dart` | Remove banner visual config entries; keep route mappings for push tap-to-navigate deep links |
| `lib/services/notification_sender.dart` | Remove `message` notification type if used only for in-app; keep `video_call`, `appointment`, `system` for push |
| `lib/models/app_notification_event.dart` | Retain for push notification parsing (deep link on tap); remove all banner display fields |
| Backend `/notifications/send` REST endpoint | No change — used for email/WhatsApp/SMS |
| `DeviceTokensTable`, `UserEndpointsTable` | Retain — required for system push |
| `NotificationDeliveriesTable` | Retain — audit log for push delivery |

---

## Risks and Dependencies

| Risk | Mitigation |
|------|-----------|
| Push permission prompt currently shown at app launch (even for in-app use) | Update `notification_manager.dart` to only prompt when user enables push reminders in settings |
| Read receipts / typing indicators entangled with `notification_manager.dart` | Extract into the chat service layer before removing banner logic |
| Users with `inAppEnabled=false` stored in SharedPreferences | No migration needed — flag is removed; SharedPreferences key can be left to expire naturally |
| Orphaned AppSync `notifications/` channel listeners | Explicitly unsubscribe in frontend before removing the subscription code |
| Community app structure unknown | Complete Phase 5 audit before coding |
| `notification_manager.dart` is 1,060 lines | Refactor carefully — extract push-only concerns into a smaller `push_notification_manager.dart` first |

---

## Execution Order

```
Phase 0  Fix WebSocket connection architecture (prerequisite)
Phase 1  Remove in-app banner widgets + update notification_manager / router
Phase 2  Remove notifications feed page + storage service
Phase 3  Extend chat_message_notifier to cover all event types
Phase 4  Backend: collapse notifications/ AppSync channel into chat/
Phase 5  Community app: audit + apply same changes
Phase 6  Cleanup unused configs, models, route entries
```

Phase 0 is a prerequisite — fixing the connection model first makes Phases 1–4 cleaner.
Phases 1–3 are frontend-only and can be developed and tested before touching the backend.
Phase 4 must be deployed before Phase 3 is released to production (chat cards need the backend to publish them).
Phase 5 is independent and can run in parallel with Phases 1–4.

---

## Appendix: WebSocket Connection Architecture — Current Problems and Fix

### What Was Found in the Code

**`lib/services/event_api_service.dart`** — Each instance opens **one raw WebSocket** to:
```
wss://ibyqhrxdnrekjpznxdvfhruswm.appsync-realtime-api.ap-south-1.amazonaws.com/event/realtime
```

**`lib/services/chat_service.dart`** — Maintains a `Map<String, EventApiService>`:
```dart
final Map<String, EventApiService> _eventApiServices = {};
// Creates a new WebSocket per conversation:
final service = EventApiService(channelName: 'chat/channel/' + conversationId);
```

**`lib/services/initialization/service_registration_config.dart`** — Registers a **global** instance:
```dart
final service = EventApiService(channelName: 'chat/channel/*');
// Used for notification routing in main.dart
```

### The N+1 Connection Problem

```
Global wildcard WS  →  wss://appsync.../event/realtime  (chat/channel/*)
Conversation 1 WS  →  wss://appsync.../event/realtime  (chat/channel/abc)
Conversation 2 WS  →  wss://appsync.../event/realtime  (chat/channel/def)
Conversation 3 WS  →  wss://appsync.../event/realtime  (chat/channel/ghi)
...
```

A therapist with 10 clients has **11 simultaneous WebSocket connections** to the same endpoint. Problems:
- Each connection has its own TCP socket, TLS handshake, and keep-alive timer
- AppSync charges per **connection-minute** — 11× the cost vs 1 connection
- The wildcard subscription `chat/channel/*` already receives ALL messages — the per-conversation instances are fully redundant and cause **duplicate event processing**
- Mobile OS background killers are more aggressive when there are many open sockets

### Is It Efficient to Keep a WebSocket Open All the Time?

**Yes — ONE persistent WebSocket is the right model for a chat app.** The cost of a single idle WebSocket is negligible:
- ~1 keep-alive frame every 30–60s (a few bytes)
- One TCP connection (< 10KB system RAM)
- Reconnects automatically on resume — the OS killing it on background is expected and already handled

**The problem is not persistent connections — it is having N connections instead of 1.**

### Fix: Single Multiplexed WebSocket (Phase 0)

AppSync Event API is designed for multiplexing. A single WebSocket can hold multiple active subscriptions by sending multiple `subscribe` messages with different `id`s. The server routes `data` messages back with the matching `id`.

#### What to Build: `RealtimeChannelService` (replaces all `EventApiService` instances)

```
Single WebSocket
    ├── subscribe id=sub-1  channel=chat/channel/abc  →  listener A
    ├── subscribe id=sub-2  channel=chat/channel/def  →  listener B
    └── subscribe id=sub-3  channel=chat/channel/ghi  →  listener C

Incoming data: { type: "data", id: "sub-2", event: {...} }
    └── router dispatches to listener B only
```

**File:** `lib/services/realtime_channel_service.dart`

```dart
class RealtimeChannelService with WidgetsBindingObserver {
  // One shared WebSocket
  WebSocket? _webSocket;

  // subscriptionId → StreamController for that channel
  final Map<String, StreamController<ChatEvent>> _subscriptions = {};

  // channel → subscriptionId (for dedup)
  final Map<String, String> _channelIds = {};

  /// Subscribe to a channel. Returns a Stream.
  /// If already subscribed, returns the existing stream.
  Stream<ChatEvent> subscribe(String channel) { ... }

  /// Unsubscribe from a channel (sends unsubscribe message to server).
  void unsubscribe(String channel) { ... }

  /// Called by ChatService when a conversation is closed/disposed.
  void release(String channel) { ... }
}
```

#### Changes Required

| File | Change |
|------|--------|
| `lib/services/event_api_service.dart` | Delete (replaced by `RealtimeChannelService`) |
| `lib/services/chat_service.dart` | Replace `Map<String, EventApiService>` with single `RealtimeChannelService`; call `subscribe(channel)` per conversation, `release(channel)` on dispose |
| `lib/services/initialization/service_registration_config.dart` | Register `RealtimeChannelService` as singleton; remove the global `EventApiService` wildcard registration |
| `lib/main.dart` | Get `RealtimeChannelService` from orchestrator instead of `EventApiService`; wire to `NotificationRouter` |

#### Lifecycle Behaviour (Unchanged)

The `WidgetsBindingObserver` reconnect-on-resume pattern in `EventApiService` is correct — keep it in `RealtimeChannelService`. When the app resumes, close and reopen the single WebSocket, then re-send all active `subscribe` messages from `_channelIds`.

#### Connection Policy

| State | Action |
|-------|--------|
| App foreground, conversations open | WebSocket connected, subscriptions active |
| App background (`paused`) | OS kills socket — expected; no action needed |
| App resume | Reconnect single socket, replay all active subscriptions |
| All conversations closed / user logs out | `unsubscribeAll()`, close socket |
| Chat screen opened | `subscribe('chat/channel/{id}')` — adds sub to existing socket |
| Chat screen closed | `release('chat/channel/{id}')` — sends unsubscribe, removes sub |

#### Cost Comparison

| Scenario | Current | After Fix |
|----------|---------|-----------|
| Therapist with 10 clients | 11 WebSocket connections | 1 WebSocket connection |
| AppSync connection-minute cost | 11× | 1× |
| Duplicate event processing | Yes (wildcard + per-conv) | No |
| Battery (keep-alive frames) | 11 timers, 11× frames | 1 timer, 1 frame |

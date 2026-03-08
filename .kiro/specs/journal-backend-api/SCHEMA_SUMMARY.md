# Journal Backend Schema Summary

## Database Tables: 2

### 1. JournalEntry
Personal journal entries with optional mood and tags.

**Fields:**
- `id` - Primary key (auto-increment)
- `userId` - Foreign key to User
- `content` - Journal entry text (required)
- `mood` - Mood string (optional, e.g., "Happy", "Sad")
- `tags` - String array (default: empty array)
- `createdAt` - Timestamp
- `updatedAt` - Timestamp

**Use Case:** Users write journal entries with optional mood and tags for organization.

### 2. DailyMood
Daily mood tracking independent of journal entries.

**Fields:**
- `id` - Primary key (auto-increment)
- `userId` - Foreign key to User
- `mood` - Mood string (required, e.g., "Happy", "Anxious")
- `createdAt` - Timestamp
- `updatedAt` - Timestamp

**Use Case:** Users can track their mood throughout the day without writing full journal entries. Enables mood analytics and trends.

## API Endpoints: 10

### Journal Entry Endpoints (5)
1. `POST /journal/entries` - Create journal entry
2. `GET /journal/entries` - List entries with filters
3. `GET /journal/entries/{entryId}` - Get single entry
4. `PUT /journal/entries/{entryId}` - Update entry
5. `DELETE /journal/entries/{entryId}` - Delete entry

### Tag Endpoint (1)
6. `GET /journal/tags` - Get unique tags from user's entries

### Daily Mood Endpoints (4)
7. `POST /journal/moods` - Create mood entry
8. `GET /journal/moods` - List mood entries with filters
9. `PUT /journal/moods/{moodId}` - Update mood entry
10. `DELETE /journal/moods/{moodId}` - Delete mood entry

## Key Design Decisions

### Why No Separate Mood Reference Table?
- Mood values are simple strings stored directly in records
- Frontend defines predefined options (Happy, Sad, Anxious, etc.)
- Backend treats them as free-form strings for flexibility
- No need for database joins or foreign keys
- Easier to add new mood options without schema changes

### Why Separate DailyMood Table?
- Users can track mood multiple times per day
- Mood tracking is independent of journaling
- Enables mood analytics and trend visualization
- Lighter weight than full journal entries
- Can be used for notifications/reminders

### Why Tags as String Array?
- Simple and efficient
- No join table needed
- Easy to query with Prisma array operators
- Tags are user-specific and informal
- No need for tag management CRUD

## Data Flow Examples

### Journal Entry with Mood and Tags
```json
{
  "id": 100,
  "userId": 1,
  "content": "Had a great therapy session today!",
  "mood": "Happy",
  "tags": ["therapy", "progress", "gratitude"],
  "createdAt": "2026-03-06T10:30:00Z",
  "updatedAt": "2026-03-06T10:30:00Z"
}
```

### Daily Mood Entry
```json
{
  "id": 50,
  "userId": 1,
  "mood": "Anxious",
  "createdAt": "2026-03-06T14:15:00Z",
  "updatedAt": "2026-03-06T14:15:00Z"
}
```

### User's Unique Tags
```json
["therapy", "progress", "gratitude", "work", "family", "exercise"]
```

## Cascade Deletion

When a User is deleted:
- All their JournalEntries are deleted
- All their DailyMood records are deleted

This keeps the database clean without orphaned records.

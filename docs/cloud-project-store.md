# Cloud Project Store

The backend can now persist users, projects, and project versions to Supabase instead of the local SQLite file.

## Backend env

Set these variables in the backend environment:

```env
PROJECT_STORE_DRIVER=supabase
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_PROJECT_USERS_TABLE=users
SUPABASE_PROJECTS_TABLE=projects
SUPABASE_PROJECT_VERSIONS_TABLE=project_versions
```

If `PROJECT_STORE_DRIVER` is left as `local`, the backend keeps using `Backend/data/project-store.sqlite`.

## Expected schema

```sql
create table if not exists users (
    id text primary key,
    display_name text not null,
    email text default '',
    created_at timestamptz not null,
    updated_at timestamptz not null,
    last_active_at timestamptz not null
);

create table if not exists projects (
    id text primary key,
    user_id text not null,
    project_name text not null,
    created_at timestamptz not null,
    updated_at timestamptz not null
);

create table if not exists project_versions (
    id text primary key,
    project_id text not null,
    user_id text not null,
    project_name text not null,
    target_room_kind text not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    workflow_id text default '',
    has_generation_result boolean not null default false,
    has_reference_photo boolean not null default false,
    payload_json jsonb not null
);
```

## Notes

- Store the Supabase service key only on the backend.
- The frontend keeps calling the same `/api/projects` endpoints.
- This setup makes the saved account/project library accessible from any device that talks to the same backend and cloud database.
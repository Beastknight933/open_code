# project

## GET /api/project

List known projects. Archived projects are excluded unless archived=true.

Parameters:
- `archived?: "true" | "false"` Set to true to include archived projects.

Returns: `Project[]`

## POST /api/project

Creates a new project in the workspace registry.

Body:
- `name: string`
- `directory: string`
- `commands?: Project.Commands`
- `icon?: Project.Icon`

Returns: `Project`

## PATCH /api/project/{projectID}

Update the project canonical directory, display metadata, and workspace commands.

Body:
- `canonical?: string`
- `name?: string`
- `icon?: Project.Icon`
- `commands?: Project.Commands`

Returns: `Project`

## DELETE /api/project/{projectID}

Safely removes project metadata while preserving source directories on disk.

Returns: `boolean`

## GET /api/project/{projectID}/folders

Lists all folders attached to this multi-folder workspace.

Returns: `ProjectWorkspace.WorkspaceFolder[]`

## POST /api/project/{projectID}/folders

Attaches a new filesystem directory to this project workspace.

Body:
- `directory: string`
- `name?: string`
- `isPrimary?: boolean`

Returns: `ProjectWorkspace.WorkspaceFolder`

## DELETE /api/project/{projectID}/folders

Detaches an attached folder without deleting its files on disk.

Body:
- `directory: string`

Returns: `boolean`

## POST /api/project/{projectID}/folders/primary

Switches the primary root folder for a multi-folder project.

Body:
- `directory: string`

Returns: `boolean`

## POST /api/project/{projectID}/folders/relink

Updates an attached workspace folder path after it moves on disk.

Body:
- `oldDirectory: string`
- `newDirectory: string`

Returns: `ProjectWorkspace.WorkspaceFolder`

## GET /api/project/{projectID}/folders/tree

Returns a unified directory tree aggregating all attached workspace roots.

Returns: `ProjectWorkspace.UnifiedNodeResponse[]`

## GET /api/project/{projectID}/attachments

Lists all persistent files and documents attached to the project.

Returns: `ProjectWorkspace.ProjectAttachment[]`

## POST /api/project/{projectID}/attachments

Uploads and indexes an attachment resource for this project.

Body:
- `name: string`
- `filePath: string`
- `mimeType?: string`

Returns: `ProjectWorkspace.ProjectAttachment`

## GET /api/project/{projectID}/attachments/search

Searches persistent project attachments by filename and extracted summary.

Parameters:
- `q: string`

Returns: `ProjectWorkspace.ProjectAttachment[]`

## GET /api/project/{projectID}/attachments/{attachmentID}/content

Reads extracted or plain-text content for a persistent project attachment.

Returns: `{ content?: string }`

## DELETE /api/project/{projectID}/attachments/{attachmentID}

Deletes a persistent attachment record and its stored copy.

Returns: `boolean`

## GET /api/project/{projectID}/conversations

Lists all persistent sessions associated with this project.

Returns: `ProjectWorkspace.ProjectConversation[]`

## POST /api/project/{projectID}/conversations

Creates a new persistent conversation linked to this project.

Body:
- `title?: string`

Returns: `ProjectWorkspace.ProjectConversation`

## PATCH /api/project/{projectID}/conversations/{sessionID}

Renames a persistent conversation belonging to this project.

Body:
- `title: string`

Returns: `boolean`

## POST /api/project/{projectID}/conversations/{sessionID}/archive

Soft-archives a persistent conversation without deleting its history.

Returns: `boolean`

## Types

- `Project`: `{ id: string; canonical: string; vcs?: string; name?: string; icon?: Project.Icon; commands?: Project.Commands; time: Project.Time; sandboxes: string[] }`
- `Project.Commands`: `{ start?: string }`
- `Project.Icon`: `{ url?: string; override?: string; color?: string }`
- `Project.Time`: `{ created: number; updated: number; active: number; archived?: number }`
- `ProjectWorkspace.ProjectAttachment`: `{ id, projectID, name, originalPath, storagePath, mimeType, category, size, createdAt, updatedAt, indexed, extractedSummary, metadata }`
- `ProjectWorkspace.ProjectConversation`: `{ sessionID: string; projectID: string; title: string; createdAt: number; updatedAt: number; messageCount: number; status: "active" | "archived" }`
- `ProjectWorkspace.UnifiedNodeResponse`: `{ name: string; path: string; type: "directory" | "file"; isRootFolder?: boolean; status?: "active" | "missing" | "unreadable"; children?: unknown[] }`
- `ProjectWorkspace.WorkspaceFolder`: `{ id: string; projectID: string; path: string; name: string; isPrimary: boolean; drive?: string; vcs?: string; status: "active" | "missing" | "unreadable"; settings?: Record<string, unknown>; addedAt: number }`

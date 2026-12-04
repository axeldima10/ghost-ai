"use client"

import { useRef } from "react"

import { EditorDialog } from "@/components/editor/editor-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { ProjectActions } from "@/hooks/use-project-actions"

const CREATE_FORM_ID = "create-project-form"
const RENAME_FORM_ID = "rename-project-form"

interface ProjectDialogsProps {
  actions: ProjectActions
}

function DialogError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  )
}

/** The Create, Rename and Delete project dialogs, driven by useProjectActions. */
export function ProjectDialogs({ actions }: ProjectDialogsProps) {
  const createInputRef = useRef<HTMLInputElement>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const {
    openDialog,
    targetProject,
    name,
    roomId,
    canSubmit,
    isSubmitting,
    error,
    setName,
    close,
    submit,
  } = actions

  function handleOpenChange(open: boolean) {
    if (!open) close()
  }

  const cancelButton = (
    <Button variant="outline" onClick={close} disabled={isSubmitting}>
      Cancel
    </Button>
  )

  return (
    <>
      <EditorDialog
        open={openDialog === "create"}
        onOpenChange={handleOpenChange}
        initialFocus={createInputRef}
        title="Create project"
        description="Give your new architecture workspace a name."
        footer={
          <>
            {cancelButton}
            <Button type="submit" form={CREATE_FORM_ID} disabled={!canSubmit}>
              Create
            </Button>
          </>
        }
      >
        <form id={CREATE_FORM_ID} onSubmit={submit} className="grid gap-2">
          <label
            htmlFor="create-project-name"
            className="text-sm font-medium text-copy-secondary"
          >
            Project name
          </label>
          <Input
            ref={createInputRef}
            id="create-project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="My architecture"
            autoComplete="off"
            disabled={isSubmitting}
          />
          <p className="text-xs text-copy-muted" aria-live="polite">
            Room ID:{" "}
            {roomId ? (
              <span className="font-mono text-copy-secondary">{roomId}</span>
            ) : (
              <span className="text-copy-faint">enter a name</span>
            )}
          </p>
          <DialogError message={error} />
        </form>
      </EditorDialog>

      <EditorDialog
        open={openDialog === "rename"}
        onOpenChange={handleOpenChange}
        initialFocus={renameInputRef}
        title="Rename project"
        description={
          <>
            Choose a new name for{" "}
            <span className="font-medium text-copy-primary">
              {targetProject?.name}
            </span>
            .
          </>
        }
        footer={
          <>
            {cancelButton}
            <Button type="submit" form={RENAME_FORM_ID} disabled={!canSubmit}>
              Rename
            </Button>
          </>
        }
      >
        <form id={RENAME_FORM_ID} onSubmit={submit} className="grid gap-2">
          <label
            htmlFor="rename-project-name"
            className="text-sm font-medium text-copy-secondary"
          >
            Project name
          </label>
          <Input
            ref={renameInputRef}
            id="rename-project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            disabled={isSubmitting}
          />
          <DialogError message={error} />
        </form>
      </EditorDialog>

      <EditorDialog
        open={openDialog === "delete"}
        onOpenChange={handleOpenChange}
        title="Delete project"
        description={
          <>
            <span className="font-medium text-copy-primary">
              {targetProject?.name}
            </span>{" "}
            will be permanently deleted. This cannot be undone.
          </>
        }
        footer={
          <>
            {cancelButton}
            <Button
              variant="destructive"
              onClick={() => submit()}
              disabled={!canSubmit}
            >
              Delete
            </Button>
          </>
        }
      >
        <DialogError message={error} />
      </EditorDialog>
    </>
  )
}

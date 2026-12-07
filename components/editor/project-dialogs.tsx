"use client"

import { useRef, type ReactNode } from "react"

import { useTranslations } from "next-intl"

import {
  dialogDestructiveAction,
  dialogPrimaryAction,
  EditorDialog,
} from "@/components/editor/editor-dialog"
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
    <p role="alert" className="rounded-xl bg-error-soft px-3 py-2 text-sm text-error">
      {message}
    </p>
  )
}

/** Bold project name inside translated sentences (`<b>` in the messages). */
const emphasis = (chunks: ReactNode) => (
  <span className="font-medium text-copy-primary">{chunks}</span>
)

/** The Create, Rename and Delete project dialogs, driven by useProjectActions. */
export function ProjectDialogs({ actions }: ProjectDialogsProps) {
  const t = useTranslations("projects")
  const tCommon = useTranslations("common")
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
      {tCommon("cancel")}
    </Button>
  )

  return (
    <>
      <EditorDialog
        open={openDialog === "create"}
        onOpenChange={handleOpenChange}
        initialFocus={createInputRef}
        title={t("create.title")}
        description={t("create.description")}
        footer={
          <>
            {cancelButton}
            <Button
              type="submit"
              form={CREATE_FORM_ID}
              disabled={!canSubmit}
              className={dialogPrimaryAction}
            >
              {t("create.submit")}
            </Button>
          </>
        }
      >
        <form id={CREATE_FORM_ID} onSubmit={submit} className="grid gap-2">
          <label
            htmlFor="create-project-name"
            className="text-sm font-medium text-copy-secondary"
          >
            {t("create.nameLabel")}
          </label>
          <Input
            ref={createInputRef}
            id="create-project-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("create.namePlaceholder")}
            autoComplete="off"
            disabled={isSubmitting}
          />
          <p className="text-xs text-copy-muted" aria-live="polite">
            {t("create.idLabel")}{" "}
            {roomId ? (
              <span className="font-mono text-copy-secondary">{roomId}</span>
            ) : (
              <span className="text-copy-faint">{t("create.idEmpty")}</span>
            )}
          </p>
          <DialogError message={error} />
        </form>
      </EditorDialog>

      <EditorDialog
        open={openDialog === "rename"}
        onOpenChange={handleOpenChange}
        initialFocus={renameInputRef}
        title={t("rename.title")}
        description={t.rich("rename.description", {
          name: targetProject?.name ?? "",
          b: emphasis,
        })}
        footer={
          <>
            {cancelButton}
            <Button
              type="submit"
              form={RENAME_FORM_ID}
              disabled={!canSubmit}
              className={dialogPrimaryAction}
            >
              {t("rename.submit")}
            </Button>
          </>
        }
      >
        <form id={RENAME_FORM_ID} onSubmit={submit} className="grid gap-2">
          <label
            htmlFor="rename-project-name"
            className="text-sm font-medium text-copy-secondary"
          >
            {t("rename.nameLabel")}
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
        title={t("delete.title")}
        description={t.rich("delete.description", {
          name: targetProject?.name ?? "",
          b: emphasis,
        })}
        footer={
          <>
            {cancelButton}
            <Button
              onClick={() => submit()}
              className={dialogDestructiveAction}
              disabled={!canSubmit}
            >
              {t("delete.submit")}
            </Button>
          </>
        }
      >
        <DialogError message={error} />
      </EditorDialog>
    </>
  )
}

"use client"

import { useRef } from "react"

import { Check, Link2, Loader2, UserPlus, Users, X } from "lucide-react"
import { useTranslations } from "next-intl"

import { dialogPrimaryAction, EditorDialog } from "@/components/editor/editor-dialog"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import type { ShareDialog as ShareDialogState } from "@/hooks/use-share-dialog"
import type { Collaborator } from "@/types/collaborator"

const INVITE_FORM_ID = "invite-collaborator-form"

interface CollaboratorRowProps {
  collaborator: Collaborator
  /** Remove handler; omitted for collaborators, who cannot manage access. */
  onRemove?: () => void
  isRemoving: boolean
}

function CollaboratorRow({
  collaborator,
  onRemove,
  isRemoving,
}: CollaboratorRowProps) {
  const t = useTranslations("share")
  const { name, email, imageUrl } = collaborator
  const label = name ?? email

  return (
    <li className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-subtle">
      <Avatar>
        {imageUrl && <AvatarImage src={imageUrl} alt="" />}
        <AvatarFallback className="bg-subtle text-copy-secondary">
          {label.charAt(0).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-copy-primary">{label}</p>
        {name && <p className="truncate text-xs text-copy-muted">{email}</p>}
      </div>
      {onRemove && (
        <Button
          variant="ghost"
          size="icon-sm"
          className="hover:text-destructive"
          onClick={onRemove}
          disabled={isRemoving}
          aria-label={t("remove", { name: label })}
        >
          {isRemoving ? <Loader2 className="animate-spin" /> : <X />}
        </Button>
      )}
    </li>
  )
}

interface ShareDialogProps {
  projectName: string
  share: ShareDialogState
}

/**
 * Collaborator list for the open project. Owners also invite, remove and copy
 * the project link; collaborators get a read-only list.
 */
export function ShareDialog({ projectName, share }: ShareDialogProps) {
  const t = useTranslations("share")
  const tCommon = useTranslations("common")
  const emailInputRef = useRef<HTMLInputElement>(null)
  const {
    isOpen,
    isOwner,
    collaborators,
    isLoading,
    error,
    email,
    isInviting,
    removingId,
    copied,
    setEmail,
    close,
    invite,
    remove,
    copyLink,
  } = share

  return (
    <EditorDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) close()
      }}
      initialFocus={isOwner ? emailInputRef : undefined}
      title={t("title", { name: projectName })}
      description={
        isOwner
          ? t("ownerDescription")
          : t("collaboratorDescription")
      }
      footer={
        isOwner ? (
          <Button variant="outline" onClick={() => void copyLink()}>
            {copied ? <Check /> : <Link2 />}
            <span aria-live="polite">{copied ? t("copied") : t("copyLink")}</span>
          </Button>
        ) : (
          <Button variant="outline" onClick={close}>
            {tCommon("close")}
          </Button>
        )
      }
    >
      {isOwner && (
        <form id={INVITE_FORM_ID} onSubmit={invite} className="flex gap-2">
          <label htmlFor="invite-email" className="sr-only">
            {t("emailLabel")}
          </label>
          <Input
            ref={emailInputRef}
            id="invite-email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={t("emailPlaceholder")}
            autoComplete="off"
            disabled={isInviting}
          />
          <Button
            type="submit"
            disabled={isInviting || email.trim() === ""}
            className={dialogPrimaryAction}
          >
            {isInviting ? <Loader2 className="animate-spin" /> : <UserPlus />}
            {t("invite")}
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <section aria-labelledby="share-people-title" className="grid gap-2">
        <h3
          id="share-people-title"
          className="text-sm font-medium text-copy-secondary"
        >
          {t("peopleTitle")}
        </h3>
        {isLoading ? (
          <div className="flex justify-center py-6 text-copy-muted">
            <Loader2 className="size-5 animate-spin" aria-label={tCommon("loading")} />
          </div>
        ) : collaborators.length > 0 ? (
          <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
            {collaborators.map((collaborator) => (
              <CollaboratorRow
                key={collaborator.id}
                collaborator={collaborator}
                isRemoving={removingId === collaborator.id}
                onRemove={
                  isOwner ? () => void remove(collaborator) : undefined
                }
              />
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 py-6 text-sm text-copy-muted">
            <Users className="size-8" />
            <p>{t("empty")}</p>
          </div>
        )}
      </section>
    </EditorDialog>
  )
}

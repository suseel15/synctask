"use client";

// ============================================================================
// CreateTeamSheet — admin-only entry point for spinning up a new team.
// ============================================================================
// Two trigger locations:
//   1. Profile → Working Mode card → "Team" toggle when no team exists yet
//      (the toggle would otherwise just flip the flag with nothing to show)
//   2. Team section → empty state when `team === null`
//
// The sheet collects the team name + an optional watchlist (default = the
// standard WhatsApp / Instagram / YouTube set). On submit:
//   • Demo mode → calls store.createTeam() which seeds the store
//   • Production → calls api.createTeam() which inserts into Supabase, then
//     the realtime channel mirrors the new team_members row back into the
//     store automatically (see lib/realtime.ts).
//
// Mobile-first: full-width sheet, 48px touch targets, no hover dependencies.
// ============================================================================

import { useState } from "react";
import { useSyncTask } from "@/lib/store";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
  SheetClose,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Users, Plus, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

interface CreateTeamSheetProps {
  /** Override the default "Create team" trigger label. */
  triggerLabel?: string;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost";
  triggerSize?: "default" | "sm" | "lg" | "icon";
  triggerClassName?: string;
  /** Optional callback fired after a team is successfully created. */
  onCreated?: () => void;
}

export function CreateTeamSheet({
  triggerLabel = "Create team",
  triggerVariant = "default",
  triggerSize = "sm",
  triggerClassName = "gap-1",
  onCreated,
}: CreateTeamSheetProps) {
  const createTeam = useSyncTask((s) => s.createTeam);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [watchlist, setWatchlist] = useState("WhatsApp, Instagram, YouTube");
  const [submitting, setSubmitting] = useState(false);

  const reset = () => {
    setName("");
    setWatchlist("WhatsApp, Instagram, YouTube");
    setSubmitting(false);
  };

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Team name is required");
      return;
    }
    if (trimmed.length < 2) {
      toast.error("Team name is too short");
      return;
    }

    setSubmitting(true);
    try {
      // Parse the comma-separated watchlist into a clean array.
      const apps = watchlist
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      // store.createTeam() is dual-path: pushes to Supabase in live mode,
      // seeds the local store in demo mode. Either way the UI flips to Team
      // Mode immediately on resolve.
      await createTeam({ name: trimmed, watchlist_apps: apps });
      toast.success(`Team "${trimmed}" created`);
      reset();
      setOpen(false);
      onCreated?.();
    } catch (e) {
      console.error("[CreateTeamSheet] submit error", e);
      toast.error("Failed to create team");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <SheetTrigger asChild>
        <Button
          variant={triggerVariant}
          size={triggerSize}
          className={triggerClassName}
        >
          {triggerVariant === "default" ? <Plus className="size-4" /> : <Users className="size-4" />}
          {triggerLabel}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md flex flex-col">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Users className="size-5 text-primary" />
            Create a new team
          </SheetTitle>
          <SheetDescription>
            You will be the team admin. After creating, you can invite members from the Team tab — they will each need to grant Usage Access before they can participate.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Team name */}
          <div className="space-y-1.5">
            <Label htmlFor="team-name">Team name</Label>
            <Input
              id="team-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Product Launch Squad"
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
              }}
            />
            <p className="text-xs text-muted-foreground">
              Visible to all team members. Can be changed later.
            </p>
          </div>

          {/* Watchlist apps */}
          <div className="space-y-1.5">
            <Label htmlFor="watchlist">Watchlist apps (optional)</Label>
            <Input
              id="watchlist"
              value={watchlist}
              onChange={(e) => setWatchlist(e.target.value)}
              placeholder="Comma-separated app names"
            />
            <p className="text-xs text-muted-foreground">
              Apps the admin wants flagged when reviewing member usage. Defaults to WhatsApp, Instagram, YouTube. Editable later in Team settings.
            </p>
          </div>

          {/* Heads-up card */}
          <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <ShieldCheck className="size-3.5" />
              What happens next
            </div>
            <ul className="text-xs text-foreground/80 space-y-1 pl-5 list-disc">
              <li>You become the team admin automatically.</li>
              <li>Team members you invite must grant Android Usage Access before they can use SyncTask with this team.</li>
              <li>You can revoke any member&apos;s monitoring access at any time — revocation is enforced at the database level (RLS).</li>
            </ul>
          </div>
        </div>

        <SheetFooter>
          <SheetClose asChild>
            <Button variant="ghost">Cancel</Button>
          </SheetClose>
          <Button onClick={submit} disabled={submitting || !name.trim()}>
            {submitting ? (
              <><Loader2 className="size-4 mr-2 animate-spin" /> Creating…</>
            ) : (
              <>Create team</>
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

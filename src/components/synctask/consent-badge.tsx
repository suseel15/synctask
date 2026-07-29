"use client";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ShieldCheck, ShieldOff, Eye } from "lucide-react";

interface Props {
  status: "sharing" | "not_sharing" | "self";
  className?: string;
}

export function ConsentBadge({ status, className }: Props) {
  if (status === "self") {
    return (
      <Badge className={cn("gap-1", className)} variant="secondary">
        <Eye className="size-3" />
        Visible to admin
      </Badge>
    );
  }
  if (status === "sharing") {
    return (
      <Badge className={cn("gap-1 bg-primary/15 text-primary hover:bg-primary/20 border-primary/30", className)}>
        <ShieldCheck className="size-3" />
        Sharing
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("gap-1 text-muted-foreground", className)}>
      <ShieldOff className="size-3" />
      Not sharing
    </Badge>
  );
}

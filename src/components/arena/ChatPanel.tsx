"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquare, Send, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Room } from "@/lib/arena/types";
import { Avatar } from "./Avatar";
import { cn } from "@/lib/utils";

export function ChatPanel({
  room,
  currentUid,
  onSend,
  className,
  compact,
}: {
  room: Room;
  currentUid: string | null;
  onSend: (text: string) => void;
  className?: string;
  compact?: boolean;
}) {
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const messages = room.chat ?? [];
  const muted = currentUid ? room.muted?.includes(currentUid) : false;

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages.length]);

  function submit() {
    const clean = text.trim();
    if (!clean) return;
    onSend(clean);
    setText("");
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          <MessageSquare size={13} className="text-arena-lime" />
          Chat da sala
        </span>
        <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
          {messages.length} msgs
        </span>
      </div>

      <div
        ref={scrollRef}
        className={cn(
          "min-h-0 flex-1 space-y-2 overflow-y-auto px-3 py-3",
          compact ? "max-h-40" : "",
        )}
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <MessageSquare size={20} className="text-muted-foreground/40" />
            <p className="mt-2 text-[11px] text-muted-foreground">
              Silence no chat. Manda um oi pra galera.
            </p>
          </div>
        ) : (
          messages.map((message) => {
            const isSystem = message.uid === "system";
            const isMe = message.uid === currentUid;
            if (isSystem) {
              return (
                <p
                  key={message.id}
                  className="rounded-lg bg-muted/40 px-2 py-1 text-center text-[10px] text-muted-foreground"
                >
                  {message.text}
                </p>
              );
            }
            return (
              <div
                key={message.id}
                className={cn("flex items-start gap-2", isMe && "flex-row-reverse")}
              >
                <Avatar avatar={message.avatar} name={message.name} size={22} />
                <div className={cn("max-w-[80%]", isMe && "text-right")}>
                  <p className="text-[9px] font-medium text-muted-foreground">
                    {isMe ? "você" : message.name}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 inline-block rounded-2xl px-2.5 py-1.5 text-[11px] leading-relaxed",
                      isMe
                        ? "rounded-br-sm bg-arena-lime/15 text-foreground"
                        : "rounded-bl-sm bg-muted/50 text-foreground",
                    )}
                  >
                    {message.text}
                  </p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="border-t border-border/60 p-2">
        {muted ? (
          <p className="flex items-center justify-center gap-1.5 py-2 text-[10px] text-arena-red">
            <VolumeX size={13} />
            Você está silenciado pelo anfitrião.
          </p>
        ) : (
          <div className="flex items-center gap-1.5">
            <input
              value={text}
              onChange={(event) => setText(event.target.value.slice(0, 240))}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
              placeholder="Fale com a sala..."
              aria-label="Mensagem do chat"
              className="h-9 min-w-0 flex-1 rounded-full border border-border/60 bg-background/50 px-3 text-[11px] outline-none placeholder:text-muted-foreground/50 focus:border-arena-lime/50"
            />
            <Button
              size="icon"
              className="size-9 shrink-0 rounded-full bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={submit}
              disabled={!text.trim()}
              aria-label="Enviar mensagem"
            >
              <Send size={14} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

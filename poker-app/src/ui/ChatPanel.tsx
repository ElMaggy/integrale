// Chat am Online-Tisch: nutzt dasselbe Chatfenster wie Billard (js/chat.js der Hauptseite),
// damit Aussehen und Quick Messages überall gleich sind.
import { useEffect, useRef } from 'react';
import { Chat } from '../../../js/chat.js';
import '../../../css/chat.css';
import { useOnline } from '../online/onlineStore';

export function ChatPanel() {
  const messages = useOnline((s) => s.chat);
  const me = useOnline((s) => s.identity?.id);
  const chatRef = useRef<Chat | null>(null);
  const shown = useRef<Set<string>>(new Set());

  useEffect(() => {
    const chat = new Chat({
      senden: (text) => useOnline.getState().sendChat(text),
      loeschen: (id) => useOnline.getState().deleteChat(id),
    }).einhaengen();
    chatRef.current = chat;
    shown.current = new Set();
    return () => {
      chat.entfernen();
      chatRef.current = null;
    };
  }, []);

  // Nur die Unterschiede ans Chatfenster geben, damit Scrollstand und Zähler erhalten bleiben.
  useEffect(() => {
    const chat = chatRef.current;
    if (!chat) return;
    const ids = new Set(messages.map((m) => m.id));
    for (const id of shown.current) if (!ids.has(id)) chat.weg(id);
    for (const m of messages) {
      if (shown.current.has(m.id)) continue;
      chat.hinzufuegen({ id: m.id, von: m.label, text: m.text, zeit: m.time, eigen: m.from === me });
    }
    shown.current = ids;
  }, [messages, me]);

  return null;
}

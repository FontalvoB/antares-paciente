import { ChatRichText } from "../../../components/ChatRichText";
import { mentionedItems } from "./mentioned-items";

export function VitaAnswer({ text, streaming }: { text: string; streaming: boolean }) {
  return <ChatRichText text={text} illustration={streaming ? undefined : itemImage} />;
}

function itemImage(line: string) {
  const items = mentionedItems(line);
  return items.length === 1 ? items[0][0] : undefined;
}

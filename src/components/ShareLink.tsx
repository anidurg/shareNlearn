// src/components/ShareLink.tsx
// Handing one item to somebody, which is not the same thing as inviting them.
//
// "Invite a friend" says *come and join this circle*, and is still exactly where
// it was. This says *I thought you would like this particular thing*, and the
// difference shows in what the link opens: an invite lands on a door, and a share
// lands on the item itself — readable, listenable, whole — with the circle
// offered underneath it afterwards. The content is the invitation.
//
// Two things it deliberately does not do. It does not copy the address bar: the
// route a member is standing on carries their own circle and folder context and
// answers nothing at all to somebody without an account, so the link is minted
// (`POST /api/shares`) and is a token that names one item. And it does not hide
// behind an icon: the chip says "Share" beside the glyph, because a bare arrow on
// a card already carrying a bookmark, a menu and a folder is one more thing to
// guess at.

import { useEffect, useState } from "react";
import {
  createItemShare,
  type ItemType,
} from "../api";
import "./sharing.css";
import { itemLink, sharedItemLink } from "../router";
import { Icon } from "./Icons";
import { ErrorLine, Modal } from "./shared";

/**
 * What the sheet calls the thing being handed over. The heading names the kind so
 * a recipient's "what am I being sent?" is answered before the link is read, and
 * a category a circle invented has no built-in word for itself, so a post falls
 * back to the plain one.
 */
const KIND_WORDS: Record<ItemType, string> = {
  song: "song",
  recipe: "recipe",
  fact: "fun fact",
  word: "word",
  book: "book",
  remedy: "remedy",
  bookmark: "bookmark",
  post: "post",
};

/**
 * The worded chip that sits on a card immediately after its primary action.
 *
 * `blurb` is the sentence that travels in a message, which each surface writes
 * for itself — "Anita shared a recipe for Genasina Holige on Share & Learn" reads
 * better than anything this component could assemble from an item it does not
 * know the shape of. `circleId` says which of the item's audiences the link
 * speaks for, and is what the recipient is offered at the end of it; leaving it
 * out lets the server pick one the sharer is actually in.
 */
export function ShareLinkButton({
  itemType,
  itemId,
  name,
  blurb,
  circleId,
  kindWord,
}: {
  itemType: ItemType;
  itemId: number;
  name: string;
  blurb: string;
  circleId?: number | null;
  kindWord?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="chip-button" onClick={() => setOpen(true)}>
        <Icon name="share" /> Share
      </button>
      {open && (
        <ShareLinkModal
          itemType={itemType}
          itemId={itemId}
          name={name}
          blurb={blurb}
          circleId={circleId}
          kindWord={kindWord}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/**
 * The share sheet uses one link for every channel.
 *
 * The link is minted as the sheet opens rather than when a button on it is
 * pressed, because every one of those buttons needs the address in hand — the
 * native sheet, the clipboard, and the three `href`s, which cannot wait on a
 * promise. Asking twice for the same item answers the same token, so opening and
 * closing this leaves no trail of dead links behind it.
 */
export function ShareLinkModal({
  itemType,
  itemId,
  name,
  blurb,
  circleId,
  kindWord,
  onClose,
}: {
  itemType: ItemType;
  itemId: number;
  name: string;
  blurb: string;
  circleId?: number | null;
  kindWord?: string;
  onClose: () => void;
}) {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);


  useEffect(() => {
    let live = true;
    createItemShare(itemType, itemId, circleId)
      .then((minted) => {
        if (live) setToken(minted);
      })
      .catch((err: Error) => {
        if (live) setError(err.message);
      });
    return () => {
      live = false;
    };
  }, [itemType, itemId, circleId]);

  const word = kindWord ?? KIND_WORDS[itemType];
  const url = token === null ? "" : sharedItemLink(token);
  return (
    <Modal eyebrow="Share & Learn" title={`Share this ${word}`} onClose={onClose}>
      <p className="share-item-name">{name}</p>
      <p className="field-hint">
        Anyone with this link can read this item, unless the circle is invite only.
        For invite-only circles, recipients must be members to read it.
      </p>
      <ErrorLine message={error} />
      {token === null && !error && <p role="status">Making the link…</p>}
      {token && <ShareOptions name={name} blurb={blurb} url={url} />}
    </Modal>
  );
}

/** These are navigation links. Only individual items use a share token. */
type LocationProps = { circleId: number; folderId?: number; name: string };

export function LocationShare(props: LocationProps) {
  const [open, setOpen] = useState(false);
  const kind = props.folderId === undefined ? "circle" : "folder";
  return <>
    <button type="button" className="chip-button location-share"
      aria-label={`Share ${kind} ${props.name}`} onClick={() => setOpen(true)}>
      <Icon name="share" /> Share
    </button>
    {open && <LocationShareModal {...props} onClose={() => setOpen(false)} />}
  </>;
}

export function LocationShareModal({ circleId, folderId, name, onClose }: LocationProps & { onClose: () => void }) {
  const kind = folderId === undefined ? "circle" : "folder";
  const url = itemLink("circles", folderId === undefined ? circleId : `${circleId}/folders/${folderId}`);
  return (
    <Modal eyebrow="Share & Learn" title={`Share ${kind}`} onClose={onClose}>
      <p className="share-item-name">{name}</p>
      <p className="field-hint">This link keeps existing access rules. Recipients may need to sign in or join the circle.</p>
      <ShareOptions name={name} blurb={`${name} · Share & Learn`} url={url} />
    </Modal>
  );
}

function ShareOptions({ name, blurb, url }: {name: string; blurb: string; url: string}) {
  const [status, setStatus] = useState("");
  const message = encodeURIComponent(blurb + "\n\n" + url);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Link copied");
    } catch {
      setStatus("Select and copy the link below.");
    }
  }
  async function more() {
    try {
      await navigator.share({ title: name, text: blurb, url });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) setStatus("Couldn’t open sharing. Try Copy link.");
    }
  }
  return <div className="send-options">
    <div className="send-grid">
      <a href={`https://wa.me/?text=${message}`} target="_blank" rel="noopener noreferrer">
        <span className="send-wa"><Icon name="share" /></span>WhatsApp
      </a>
      <button type="button" onClick={copy}>
        <span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1"/></svg></span>Copy link
      </button>
      <a href={`mailto:?subject=${encodeURIComponent(name)}&body=${message}`}>
        <span aria-hidden="true">✉</span>Email
      </a>
      <a href={`sms:?&body=${message}`}><span aria-hidden="true">💬</span>Messages</a>
      {typeof navigator.share === "function" &&
        <button type="button" onClick={more}><span><Icon name="more" /></span>More</button>}
    </div>
    <div role="status">{status}</div>
    <input aria-label="Share link" readOnly value={url} onFocus={e => e.currentTarget.select()} />
    <a href={url} target="_blank" rel="noopener noreferrer">Open link in new tab ↗</a>
  </div>;
}

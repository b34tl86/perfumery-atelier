
"use client";

import { useEffect } from "react";
import { hasMoney } from "@/lib/currency";

/**
 * Finds every text that names an amount, in any currency, for the stylesheet to
 * hide, and any figure marked data-money because its currency stands elsewhere. The page itself is left as it is: React keeps hold of
 * the nodes it drew, and fails when one was moved. A browser without
 * highlights gets a mark on the element around the text instead.
 */
function hideAmounts() {
  const found: Text[] = [];
  if (document.body.classList.contains("privacy-mode")) {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const node = walk.currentNode as Text;
      if (hasMoney(node.data) || node.parentElement?.closest("[data-money]")) found.push(node);
    }
  }
  if ("highlights" in CSS) {
    CSS.highlights.set("amount", new Highlight(...found.map((node) => new StaticRange({ startContainer: node, startOffset: 0, endContainer: node, endOffset: node.length }))));
    return;
  }
  const around = new Set(found.map((node) => node.parentElement));
  for (const el of [...document.querySelectorAll("[data-amount]"), ...around]) el?.toggleAttribute("data-amount", around.has(el as HTMLElement));
}

export function PrivacyProvider() {
  useEffect(() => {
    const saved = localStorage.getItem("privacy_mode") === "true";
    if (saved) {
      document.body.classList.add("privacy-mode");
      hideAmounts();
    }

    const handleToggle = (e: CustomEvent<{ active: boolean }>) => {
      const active = e.detail.active;
      if (active) {
        document.body.classList.add("privacy-mode");
        localStorage.setItem("privacy_mode", "true");
      } else {
        document.body.classList.remove("privacy-mode");
        localStorage.setItem("privacy_mode", "false");
      }
      hideAmounts();
    };
    
    window.addEventListener("toggle-privacy", handleToggle as EventListener);
    
    const observer = new MutationObserver(hideAmounts);
    
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => {
      window.removeEventListener("toggle-privacy", handleToggle as EventListener);
      observer.disconnect();
    };
  }, []);

  return null;
}

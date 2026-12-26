
"use client";

import { useEffect } from "react";
import { BASE, shownCode } from "@/lib/currency";

export function PrivacyProvider() {
  useEffect(() => {
    const saved = localStorage.getItem("privacy_mode") === "true";
    if (saved) {
      document.body.classList.add("privacy-mode");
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
    };
    
    window.addEventListener("toggle-privacy", handleToggle as EventListener);
    
    // Hide text that names an amount, in AED or the currency shown
    const observer = new MutationObserver(() => {
      if (!document.body.classList.contains("privacy-mode")) return;
      
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      let node;
      const toWrap = [];
      while ((node = walk.nextNode())) {
        if (node.nodeValue && (node.nodeValue.includes(`${BASE} `) || node.nodeValue.includes(`${shownCode()} `)) && node.parentElement && !node.parentElement.classList.contains("obfuscated")) {
          toWrap.push(node);
        }
      }
      
      for (const node of toWrap) {
        const span = document.createElement("span");
        span.className = "obfuscated";
        node.parentElement?.replaceChild(span, node);
        span.appendChild(node);
      }
    });
    
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => {
      window.removeEventListener("toggle-privacy", handleToggle as EventListener);
      observer.disconnect();
    };
  }, []);

  return null;
}

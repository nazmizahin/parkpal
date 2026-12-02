
"use client";

import { useEffect } from "react";

export default function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((registration) => {
          console.log(
            "ParkPal service worker registered:",
            registration.scope
          );
        })
        .catch((error) => {
          console.error(
            "ParkPal service worker registration failed:",
            error
          );
        });
    }
  }, []);

  return null;
}
<script setup lang="ts">
/** One button for the computer you are on, and a plain link to the other one. */
const BASE = "https://github.com/williambgronsberg/-chesscore-web/releases/download/desktop";
const FILES = {
  mac: { name: "Mac", url: `${BASE}/ChessCore-mac.dmg` },
  windows: { name: "Windows", url: `${BASE}/ChessCore-windows.exe` },
};

function detect(): keyof typeof FILES | null {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string; mobile?: boolean } };
  const os = nav.userAgentData?.platform || nav.userAgent;
  if (nav.userAgentData?.mobile || /Android|iPhone|iPad|iPod/i.test(nav.userAgent)) return null;
  if (/Win/i.test(os)) return "windows";
  // An iPad says it is a Mac, but a Mac has no touch screen.
  if (/Mac/i.test(os)) return nav.maxTouchPoints > 1 ? null : "mac";
  return null;
}
const mine = detect();
const other = mine === "mac" ? FILES.windows : FILES.mac;
</script>

<template>
  <div class="download">
    <template v-if="mine">
      <a class="btn primary" :href="FILES[mine].url">Download for {{ FILES[mine].name }}</a>
      <a class="download-other" :href="other.url">Get it for {{ other.name }}</a>
    </template>
    <!-- A phone, a tablet or Linux: nothing to install here, so show both without pushing one. -->
    <p v-else>
      Also an app for <a :href="FILES.mac.url">Mac</a> and <a :href="FILES.windows.url">Windows</a>.
    </p>
  </div>
</template>

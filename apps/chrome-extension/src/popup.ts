const fullPageBtn = document.getElementById("fullPageBtn") as HTMLButtonElement;
const pickerBtn = document.getElementById("pickerBtn") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLDivElement;

async function getActiveTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error("No active tab found.");
  return tab.id;
}

async function injectContentScript(tabId: number): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content.js"],
  });
}

fullPageBtn.addEventListener("click", async () => {
  statusEl.textContent = "Capturing full page...";
  try {
    const tabId = await getActiveTabId();
    await injectContentScript(tabId);
    const res = await chrome.tabs.sendMessage(tabId, { type: "CAPTURE_FULL_PAGE" });
    statusEl.textContent = res?.ok ? "Downloaded .h2f.json!" : `Error: ${res?.error}`;
  } catch (err) {
    statusEl.textContent = err instanceof Error ? err.message : String(err);
  }
});

pickerBtn.addEventListener("click", async () => {
  statusEl.textContent = "Click any element on the page (Esc to cancel)...";
  try {
    const tabId = await getActiveTabId();
    await injectContentScript(tabId);
    await chrome.tabs.sendMessage(tabId, { type: "START_ELEMENT_PICKER" });
    window.close();
  } catch (err) {
    statusEl.textContent = err instanceof Error ? err.message : String(err);
  }
});

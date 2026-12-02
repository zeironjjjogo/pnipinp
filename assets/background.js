// let PiPKeepsFocus = false;  // The PiP window keeps focus since last action. e.g. srcwindow is still shown

/*
    {
        srcTabId: number;
        pipWnd: chrome.windows.Window | {};
        histories: {
            before?: {
                visible: boolean;
                stamp: number;
            },
            current?: {
                visible: boolean;
                stamp: number;
            }
        };
        PiPKeepsFocus: boolean;
    }
*/

const AllType = [
    "normal", 
    "devtools", 
    "popup"
];

/**
 * 
 * @param {boolean} visible 
 */
async function PushHistory(visible)
{
    const { histories } = await chrome.storage.local.get("histories");
    const newAttr = {
        histories: {
            current: {
                visible: visible,
                stamp: performance.now()
            }
        }
    };

    if (histories?.current) {
        newAttr.histories.before = histories.current;
    }

    await chrome.storage.local.set(newAttr);
}

chrome.action.onClicked.addListener(async (tab) => {
    if (!tab.id) return;
    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["main.js"]
    });
});

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    console.log(message);
    try {
        if (message.action === "createdPiP") {
            const tabs = await chrome.tabs.query({});
            const tab = sender.tab || tabs.find(t => t.url === message.url);
            if (tab) {
                console.log(`Successfully get the tab from ${sender.tab ? "sender" : "result of query"}.`);
                const pipTab = tabs.filter(t => t.openerTabId === tab.id && t.windowId !== tab.windowId)[0];
                console.log("tabs: ", pipTab, tabs);

                const pipWnd = await chrome.windows.get(pipTab.windowId);
                const newAttr = {
                    srcTabId: tab.id,
                    pipWnd: pipWnd,
                    histories: {
                        current: {
                            visible: true,
                            stamp: performance.now()
                        }
                    }
                };
                await chrome.storage.local.set(newAttr);

            } else {
                console.log("Failed to get the source tab.");
            }
            await chrome.storage.local.set({ PiPKeepsFocus: true });

        } else if (message.action === "onBlurPiP") {
            await chrome.storage.local.set({ PiPKeepsFocus: false });

        } else if (message.action === "onBlur") {
            await PushHistory(false);

            const lastWnd = await chrome.windows.getLastFocused();
            const { pipWnd } = await chrome.storage.local.get("pipWnd");
            await chrome.storage.local.set({ PiPKeepsFocus: lastWnd.id === pipWnd.id });

        } else if (message.action === "onFocus") {
            await PushHistory(true);

        } else if (message.action === "switchWindow") {
            const now = performance.now();
            const {
                srcTabId,
                histories,
                PiPKeepsFocus
            } = await chrome.storage.local.get(["srcTabId", "histories", "PiPKeepsFocus"]);

            console.log(srcTabId, histories, PiPKeepsFocus);

            const srcTab = await chrome.tabs.get(srcTabId);
            const srcWnd = await chrome.windows.get(srcTab.windowId);

            const nowClickedPiP = now - histories.current.stamp < 200;
            const latestVisibility = PiPKeepsFocus || (nowClickedPiP ? histories.before : histories.current).visible;

            const doesFocusOnTab = !srcTab.active;
            const doesFocusOnWnd = message.closing || srcWnd.state === "minimized" || doesFocusOnTab || !latestVisibility;

            const updateInfo =  doesFocusOnWnd ? { focused: true } : { state: "minimized" };

            await chrome.windows.update(srcWnd.id, updateInfo);
            if (doesFocusOnTab) {
                await chrome.tabs.update(srcTab.id, { active: true });
            }

            sendResponse(updateInfo);

        } else {
            console.log("Unknown message received: ", message);
        }

        if (message.closing) {
            await chrome.storage.local.set({
                srcTabId: 0,
                pipWnd: {},
                histories: {},
                PiPKeepsFocus: false
            });
        }

    } catch (err) {
        console.error(message.action, err)
    }
    
    return true;
});

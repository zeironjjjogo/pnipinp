let g_srcTab = {};
let g_pipWnd = {};
let vsb_hst = {
    before: {
        visible: false,
        stamp: performance.now()
    },
    current: {
        visible: false,
        stamp: performance.now()
    }
};
let PiPKeepsFocus = false;  // The PiP window keeps focus since last action. e.g. srcwindow is still shown

const AllType = [
    "normal", 
    "devtools", 
    "popup"
];

function PushHistory(visible)
{
    const { histories } = chrome.storage.session.get("histories");
    if (histories) {
        chrome.storage.session.set({
            histories: {
                before: histories.current,
                current: {
                    visible: visible,
                    stamp: performance.now()
                }
            }
        });
    } else {
        chrome.storage.session.set({
            histories: {
                current: {
                    visible: visible,
                    stamp: performance.now()
                }
            }
        });
    }
}

function constName(id) {
    if (id === chrome.windows.WINDOW_ID_NONE) return `NONE(${id})`;
    if (id === g_srcTab.id) return `SrcTab(${id})`;
    if (id === g_srcTab.windowId) return `SrcWnd(${id})`;
    if (id === g_pipWnd.id) return `PiPWnd(${id})`;
    return id;
}

chrome.action.onClicked.addListener(async (tab) => {
    if (!tab.id) return;
    g_srcTab = tab;
    await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["main.js"]
    });
    const [pipTab] = await chrome.tabs.query({ lastFocusedWindow: true });
    const pipWin = await chrome.windows.get(pipTab.windowId);
    if (pipWin.alwaysOnTop) {
        g_pipWnd = pipWin;
    } else {
        console.log("failed to get pipwin");
    }
});

// chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
//     if (message.action === "switchWindow") {
//         console.log("onSwitchWindow");
//         try {
//             const now = performance.now();
//             const nowClickedPiP = now - vsb_hst.current.stamp < 200;
//             const latestVisibility = PiPKeepsFocus || (nowClickedPiP ? vsb_hst.before : vsb_hst.current).visible;

//             console.log(`before windows.get: ${g_srcTab.id}`, {
//                 nowClickedPiP: nowClickedPiP,
//                 latestVisibility: latestVisibility
//             }, vsb_hst);

//             const srcTab = await chrome.tabs.get(g_srcTab.id);
//             const srcWnd = await chrome.windows.get(srcTab.windowId);

//             const doesFocusOnTab = !srcTab.active;
//             const doesFocusOnWnd = message.closing || srcWnd.state === "minimized" || doesFocusOnTab || !latestVisibility;

//             console.log(doesFocusOnWnd ? "to Focus" : "to Hide");

//             const updateInfo = doesFocusOnWnd ? { focused: true } : { state: "minimized" };

//             await chrome.windows.update(srcWnd.id, updateInfo);
//             if (doesFocusOnTab) {
//                 await chrome.tabs.update(srcTab.id, { active: true });
//             }

//             sendResponse(updateInfo);

//         } catch (err) {
//             console.error(err);
//         }

//     } else if (message.action === "onBlur" || message.action === "onFocus") {
//         const now = performance.now();
//         console.log(`${message.action}: ${now}`);
//         vsb_hst = {
//             before: vsb_hst.current,
//             current: {
//                 visible: message.action === "onFocus",
//                 stamp: now
//             }
//         };

//         if (message.action === "onBlur") {
//             const last = await chrome.windows.getLastFocused();
//             console.log(last.id === g_pipWnd.id);
//             PiPKeepsFocus = last.id === g_pipWnd.id;
//         }

//     } else if (message.action === "onBlurPiP") {
//         PiPKeepsFocus = false;
//     } else if (message.action === "createdPiP") {
//         const tabs = await chrome.tabs.query({});
//         const tab = sender.tab || tabs.find(t => t.url === message.url);

//         if (tab) {
//             console.log(`Successfully get the tab from ${sender.tab ? "sender" : "result of query"}.`);
//             g_srcTab = tab;
//             const pipTab = tabs.filter(t => t.openerTabId === tab.id && t.windowId !== tab.windowId)[0];
//             console.log("tabs: ", pipTab, tabs);
//             g_pipWnd = await chrome.windows.get(pipTab.windowId);
//         } else {
//             console.log("Failed to get the source tab.");
//         }
//         PiPKeepsFocus = true;

//         console.log(g_srcTab, g_pipWnd);

//     } else {
//         console.log(`Unexpected message received: ${message.action}`);
//     }

//     if (message.closing) {
//         g_srcTab = {};
//         g_pipWnd = {};
//         vsb_hst = {
//             before: {
//                 visible: false,
//                 stamp: performance.now()
//             },
//             current: {
//                 visible: false,
//                 stamp: performance.now()
//             }
//         };
//         PiPKeepsFocus = false;
//     }
//     return true;
// });

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    if (message.action === "createdPiP") {
        const tabs = await chrome.tabs.query({});
        const tab = sender.tab || tabs.find(t => t.url === message.url);
        if (tab) {
            console.log(`Successfully get the tab from ${sender.tab ? "sender" : "result of query"}.`);
            // g_srcTab = tab;
            const pipTab = tabs.filter(t => t.openerTabId === tab.id && t.windowId !== tab.windowId)[0];
            console.log("tabs: ", pipTab, tabs);
            const pipWnd = await chrome.windows.get(pipTab.windowId);
            chrome.storage.local.set({
                srcTab: tab,
                pipWnd: pipWnd,
                histories: {
                    current: {
                        visible: true,
                        stamp: performance.now()
                    }
                }
            });
        } else {
            console.log("Failed to get the source tab.");
        }
        chrome.storage.local.set({PiPKeepsFocus: true});
    } else if (message.action === "onBlurPiP") {
        chrome.storage.local.set({ PiPKeepsFocus: false });
    } else if (message.action === "onBlur") {
        PushHistory(false);
        const lastWnd = await chrome.windows.getLastFocused();
        const { pipWnd } = await chrome.storage.local.get("pipWnd");
        chrome.storage.local.set({ PiPKeepsFocus: lastWnd.id === pipWnd.id });
    } else if (message.action === "onFocus") {
        PushHistory(true);
    } else if (message.action === "switchWindow") {
        try {
            const now = performance.now();
            const { histories } = await chrome.storage.local.get("histories");
            const { PiPKeepsFocus } = await chrome.storage.local.get("PiPKeepsFocus");
            const { srcTab } = await chrome.storage.local.get("srcTab");

            console.log(histories, PiPKeepsFocus, srcTab);

            let nowSrcTab = null;
            nowSrcTab = await chrome.tabs.get(srcTab.id);

            const srcWnd = await chrome.windows.get(nowSrcTab.windowId);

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
        } catch (err) {
            console.error(err);
        }
    } else {
        console.log("Unknown message received: ", message);
    }

    if (message.closing) {
        chrome.storage.local.set({
            srcTab: {},
            pipWnd: {},
            histories: {},
            PiPKeepsFocus: false
        });
    }

    return true;
});

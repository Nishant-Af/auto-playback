const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const ROOT = path.resolve(__dirname, "..");

class EventTargetMock {
  constructor() {
    this.listeners = new Map();
  }

  addEventListener(type, listener) {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  addListener(listener) {
    this.chromeListeners ??= [];
    this.chromeListeners.push(listener);
  }

  dispatchEvent(event) {
    event.target = this;
    for (const listener of this.listeners.get(event.type) ?? []) {
      listener(event);
    }
    return true;
  }
}

class EventMock {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
}

async function readProjectFile(name) {
  return readFile(path.join(ROOT, name), "utf8");
}

async function createHarness(options = {}) {
  const document = new EventTargetMock();
  const window = new EventTargetMock();
  const storageChanged = new EventTargetMock();
  const runtimeMessages = new EventTargetMock();
  const videoListeners = new Map();
  const response = {
    videoDetails: {
      videoId: options.videoId ?? "video-one",
      channelId: options.channelId ?? "UCexample",
      author: options.channelName ?? "Example Channel"
    },
    microformat: {
      playerMicroformatRenderer: { category: options.category ?? "Education" }
    }
  };
  const pauseThrows = options.pauseThrows ?? false;
  let hasFocus = true;
  const video = {
    paused: options.paused ?? false,
    webkitPresentationMode: "inline",
    addEventListener(type, listener) {
      const listeners = videoListeners.get(type) ?? [];
      listeners.push(listener);
      videoListeners.set(type, listeners);
    },
    pause() {
      if (pauseThrows) throw new Error("pause rejected");
      this.paused = true;
      for (const listener of videoListeners.get("pause") ?? []) {
        listener({ type: "pause", currentTarget: this });
      }
    },
    play() {
      this.paused = false;
      for (const listener of videoListeners.get("play") ?? []) {
        listener({ type: "play", currentTarget: this });
      }
      return Promise.resolve();
    }
  };
  document.visibilityState = "visible";
  document.pictureInPictureElement = options.pictureInPicture ? video : null;
  document.hasFocus = () => hasFocus;
  document.querySelector = () => video;
  document.getElementById = (id) => id === "movie_player"
    ? {
        getPlayerResponse: options.bridgeThrows
          ? () => { throw new Error("player API unavailable"); }
          : () => response
      }
    : null;

  const values = {
    enabled: options.enabled ?? true,
    alwaysPlayChannels: options.alwaysPlayChannels ?? {}
  };
  let releaseSettings;
  const settingsReady = options.delaySettings
    ? new Promise((resolve) => {
        releaseSettings = resolve;
      })
    : Promise.resolve();
  const chrome = {
    storage: {
      local: {
        async get(keys) {
          await settingsReady;
          return Object.fromEntries(keys
            .filter((key) => key in values)
            .map((key) => [key, values[key]]));
        },
        async set(update) {
          Object.assign(values, update);
        }
      },
      onChanged: storageChanged
    },
    runtime: {
      onMessage: runtimeMessages
    }
  };
  const location = {
    href: options.url ?? `https://www.youtube.com/watch?v=${options.videoId ?? "video-one"}`
  };
  const context = vm.createContext({
    chrome,
    document,
    window,
    location,
    URL,
    Event: EventMock,
    CustomEvent: EventMock,
    setTimeout,
    clearTimeout,
    console
  });

  await Promise.all([
    readProjectFile("player-bridge.js"),
    readProjectFile("content.js")
  ]).then(([bridge, content]) => {
    vm.runInContext(bridge, context);
    if (options.bridgePublishesBeforeContent) {
      window.dispatchEvent(new EventMock("yt-page-data-updated"));
    }
    vm.runInContext(content, context);
  });
  await new Promise((resolve) => setImmediate(resolve));

  async function sendRuntimeMessage(type) {
    const listener = runtimeMessages.chromeListeners?.[0];
    if (!listener) return undefined;
    return new Promise((resolve) => {
      const keepOpen = listener({ type }, {}, resolve);
      if (!keepOpen) resolve(undefined);
    });
  }

  return {
    chrome,
    document,
    location,
    response,
    releaseSettings: () => releaseSettings?.(),
    sendRuntimeMessage,
    listenerCount: (type) => videoListeners.get(type)?.length ?? 0,
    setFocus(value) {
      hasFocus = value;
    },
    video,
    window
  };
}

async function departByTab(harness) {
  harness.document.visibilityState = "hidden";
  harness.document.dispatchEvent(new EventMock("visibilitychange"));
  await new Promise((resolve) => setImmediate(resolve));
}

async function returnToTab(harness) {
  harness.document.visibilityState = "visible";
  harness.document.dispatchEvent(new EventMock("visibilitychange"));
  await new Promise((resolve) => setImmediate(resolve));
}

test("visibility departure pauses once and return resumes extension-owned playback", async () => {
  const harness = await createHarness();
  await departByTab(harness);
  assert.equal(harness.video.paused, true);

  await returnToTab(harness);
  assert.equal(harness.video.paused, false);
});

test("a user-paused video remains paused on return", async () => {
  const harness = await createHarness({ paused: true });
  await departByTab(harness);
  await returnToTab(harness);
  assert.equal(harness.video.paused, true);
});

test("returning before settings load completes cancels the stale departure pause", async () => {
  const harness = await createHarness({ delaySettings: true });
  harness.document.visibilityState = "hidden";
  harness.document.dispatchEvent(new EventMock("visibilitychange"));
  harness.document.visibilityState = "visible";
  harness.document.dispatchEvent(new EventMock("visibilitychange"));
  harness.releaseSettings();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.video.paused, false);
});

test("blur pauses only after the focus check and focus return resumes", async () => {
  const harness = await createHarness();
  harness.setFocus(false);
  harness.window.dispatchEvent(new EventMock("blur"));
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(harness.video.paused, true);

  harness.setFocus(true);
  harness.window.dispatchEvent(new EventMock("focus"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.video.paused, false);
});

test("rapid blur and focus cycles cancel pending pauses", async () => {
  const harness = await createHarness();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    harness.setFocus(false);
    harness.window.dispatchEvent(new EventMock("blur"));
    await new Promise((resolve) => setTimeout(resolve, 10));
    harness.setFocus(true);
    harness.window.dispatchEvent(new EventMock("focus"));
  }
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal(harness.video.paused, false);
});

test("live streams resume after an extension-owned pause", async () => {
  const harness = await createHarness({
    url: "https://www.youtube.com/live/live-one",
    videoId: "live-one"
  });
  await departByTab(harness);
  assert.equal(harness.video.paused, true);
  await returnToTab(harness);
  assert.equal(harness.video.paused, false);
});

test("separate tabs resume only their own extension-paused video", async () => {
  const firstTab = await createHarness({ videoId: "first" });
  const secondTab = await createHarness({ videoId: "second" });
  await departByTab(firstTab);
  assert.equal(firstTab.video.paused, true);
  assert.equal(secondTab.video.paused, false);

  await returnToTab(secondTab);
  assert.equal(secondTab.video.paused, false);
  await returnToTab(firstTab);
  assert.equal(firstTab.video.paused, false);
});

test("reused video elements do not accumulate event listeners across videos", async () => {
  const harness = await createHarness();
  for (let index = 2; index <= 30; index += 1) {
    const videoId = `video-${index}`;
    harness.location.href = `https://www.youtube.com/watch?v=${videoId}`;
    harness.response.videoDetails.videoId = videoId;
    harness.window.dispatchEvent(new EventMock("yt-navigate-finish"));
  }
  assert.equal(harness.listenerCount("pause"), 1);
  assert.equal(harness.listenerCount("play"), 1);
  assert.equal(harness.listenerCount("loadedmetadata"), 1);
});

test("a play event while present does not cause a pause", async () => {
  const harness = await createHarness({ paused: true });
  await harness.video.play();
  assert.equal(harness.video.paused, false);
});

test("invalid metadata and bridge exceptions do not change playback", async () => {
  const invalidMetadata = await createHarness();
  invalidMetadata.document.dispatchEvent(new EventMock("auto-playback:player-info", {
    detail: "{not-json"
  }));
  assert.equal(invalidMetadata.video.paused, false);

  const bridgeFailure = await createHarness({ bridgeThrows: true });
  await departByTab(bridgeFailure);
  assert.equal(bridgeFailure.video.paused, false);
});

test("a thrown pause call is contained and does not create stale ownership", async () => {
  const harness = await createHarness({ pauseThrows: true });
  await departByTab(harness);
  assert.equal(harness.video.paused, false);
  harness.document.visibilityState = "visible";
  harness.document.dispatchEvent(new EventMock("visibilitychange"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.video.paused, false);
});

test("invalid settings types fall back to safe defaults", async () => {
  const harness = await createHarness({
    enabled: "false",
    alwaysPlayChannels: ["not-a-channel-map"]
  });
  await departByTab(harness);
  assert.equal(harness.video.paused, true);
});

test("re-enabling the extension resumes an owned pause while visible", async () => {
  const harness = await createHarness();
  await departByTab(harness);
  assert.equal(harness.video.paused, true);

  harness.chrome.storage.onChanged.chromeListeners.forEach((listener) => {
    listener({ enabled: { oldValue: true, newValue: false } }, "local");
  });
  harness.document.visibilityState = "visible";

  harness.chrome.storage.onChanged.chromeListeners.forEach((listener) => {
    listener({ enabled: { oldValue: false, newValue: true } }, "local");
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(harness.video.paused, false);
});

test("SPA navigation clears ownership for a replaced video", async () => {
  const harness = await createHarness();
  await departByTab(harness);
  assert.equal(harness.video.paused, true);

  harness.location.href = "https://www.youtube.com/watch?v=video-two";
  harness.response.videoDetails.videoId = "video-two";
  harness.window.dispatchEvent(new EventMock("yt-navigate-finish"));
  await returnToTab(harness);
  assert.equal(harness.video.paused, true);
});

test("Music category and - Topic channels are not paused", async (t) => {
  for (const options of [
    { category: "Music" },
    { channelName: "Example - Topic" }
  ]) {
    await t.test(options.category ?? options.channelName, async () => {
      const harness = await createHarness(options);
      await departByTab(harness);
      assert.equal(harness.video.paused, false);
    });
  }
});

test("Picture-in-Picture and disabled extension are not paused", async (t) => {
  for (const options of [{ pictureInPicture: true }, { enabled: false }]) {
    await t.test(options.pictureInPicture ? "PiP" : "disabled", async () => {
      const harness = await createHarness(options);
      await departByTab(harness);
      assert.equal(harness.video.paused, false);
    });
  }
});

test("removing a saved channel exception restores departure pausing", async () => {
  const channelId = "UCsaved";
  const harness = await createHarness({
    channelId,
    alwaysPlayChannels: { [channelId]: "Saved Channel" }
  });
  let channel = await harness.sendRuntimeMessage("GET_CHANNEL");
  assert.equal(channel.isAlwaysPlay, true);

  const changes = harness.chrome.storage.onChanged;
  for (const listener of changes.chromeListeners ?? []) {
    listener({ alwaysPlayChannels: { oldValue: { [channelId]: "Saved Channel" }, newValue: {} } }, "local");
  }
  channel = await harness.sendRuntimeMessage("GET_CHANNEL");
  assert.equal(channel.isAlwaysPlay, false);

  await departByTab(harness);
  assert.equal(harness.video.paused, true);
});

test("a saved channel exception applies to its other videos", async () => {
  const channelId = "UCsaved";
  const harness = await createHarness({
    channelId,
    alwaysPlayChannels: { [channelId]: "Saved Channel" }
  });
  harness.location.href = "https://www.youtube.com/watch?v=another-video";
  harness.response.videoDetails.videoId = "another-video";
  harness.window.dispatchEvent(new EventMock("yt-navigate-finish"));
  await departByTab(harness);
  assert.equal(harness.video.paused, false);
});

test("SPA navigation refreshes current player metadata before departure", async () => {
  const harness = await createHarness({ category: "Music" });
  await departByTab(harness);
  assert.equal(harness.video.paused, false);

  harness.location.href = "https://www.youtube.com/watch?v=tutorial-two";
  harness.response.videoDetails.videoId = "tutorial-two";
  harness.response.videoDetails.author = "Tutorial Channel";
  harness.response.microformat.playerMicroformatRenderer.category = "Education";
  harness.window.dispatchEvent(new EventMock("yt-navigate-finish"));
  await departByTab(harness);
  assert.equal(harness.video.paused, true);
});

test("metadata requests still receive data published before the content script starts", async () => {
  const harness = await createHarness({ bridgePublishesBeforeContent: true });
  const channel = await harness.sendRuntimeMessage("GET_CHANNEL");
  assert.equal(channel.channelId, "UCexample");
  assert.equal(channel.videoId, "video-one");
});

test("YouTube Shorts use the same pause and resume behavior", async () => {
  const harness = await createHarness({
    url: "https://www.youtube.com/shorts/short-one",
    videoId: "short-one"
  });
  await departByTab(harness);
  assert.equal(harness.video.paused, true);
  await returnToTab(harness);
  assert.equal(harness.video.paused, false);
});

test("manifest limits matching and permissions to the intended host and storage", async () => {
  const manifest = JSON.parse(await readProjectFile("manifest.json"));
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.host_permissions, ["https://www.youtube.com/*"]);
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.content_scripts.every((script) =>
    script.matches.length === 1 && script.matches[0] === "https://www.youtube.com/*"), true);
});

(() => {
  const INFO_EVENT = "auto-playback:player-info";
  const REQUEST_EVENT = "auto-playback:request-player-info";
  const PAGE_EVENTS = ["yt-page-data-updated", "yt-navigate-finish", "yt-player-updated"];

  let playerInfo = null;
  let currentVideo = null;
  let pauseOwner = null;
  let extensionPausePending = false;
  let blurTimer = null;
  let settings = { enabled: true, alwaysPlayChannels: {} };
  let settingsReady = false;

  const settingsReadyPromise = chrome.storage.local
    .get(["enabled", "alwaysPlayChannels"])
    .then((stored) => {
      settings.enabled = typeof stored.enabled === "boolean" ? stored.enabled : true;
      settings.alwaysPlayChannels = stored.alwaysPlayChannels &&
        typeof stored.alwaysPlayChannels === "object" &&
        !Array.isArray(stored.alwaysPlayChannels)
        ? stored.alwaysPlayChannels
        : {};
      settingsReady = true;
    })
    .catch((error) => {
      console.error("Auto Playback could not load settings:", error);
    });

  function getVideoId() {
    const url = new URL(location.href);
    return url.searchParams.get("v") ??
      url.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/)?.[1] ??
      "";
  }

  function getVideo() {
    return document.querySelector("video.html5-main-video") ?? document.querySelector("video");
  }

  function isPictureInPicture(video) {
    return Boolean(video && document.pictureInPictureElement === video) ||
      video?.webkitPresentationMode === "picture-in-picture";
  }

  function isAway() {
    return document.visibilityState === "hidden" || !document.hasFocus();
  }

  function requestPlayerInfo() {
    document.dispatchEvent(new Event(REQUEST_EVENT));
  }

  function handlePlayerInfo(event) {
    let nextInfo;
    try {
      nextInfo = JSON.parse(event.detail);
    } catch (error) {
      console.warn("Auto Playback received invalid player metadata:", error);
      return;
    }

    const videoId = getVideoId();
    if (!nextInfo || typeof nextInfo.videoId !== "string" || !nextInfo.videoId ||
        (videoId && videoId !== nextInfo.videoId)) return;
    if (pauseOwner && pauseOwner.videoId !== nextInfo.videoId) {
      pauseOwner = null;
      extensionPausePending = false;
    }
    playerInfo = {
      videoId: nextInfo.videoId,
      channelId: typeof nextInfo.channelId === "string" ? nextInfo.channelId : "",
      channelName: typeof nextInfo.channelName === "string" ? nextInfo.channelName : "",
      category: typeof nextInfo.category === "string" ? nextInfo.category : ""
    };
    bindVideo();
  }

  function bindVideo() {
    const video = getVideo();
    if (video === currentVideo) return;
    if (pauseOwner && pauseOwner.video !== video) {
      pauseOwner = null;
      extensionPausePending = false;
    }
    currentVideo = video;
    if (!video) return;
    video.addEventListener("pause", handleVideoPause);
    video.addEventListener("play", handleVideoPlay);
    video.addEventListener("loadedmetadata", requestPlayerInfo);
  }

  function handleVideoPause(event) {
    if (extensionPausePending && event.currentTarget === pauseOwner?.video) {
      extensionPausePending = false;
      return;
    }
    if (event.currentTarget === pauseOwner?.video) pauseOwner = null;
  }

  function handleVideoPlay(event) {
    if (event.currentTarget !== pauseOwner?.video) return;
    pauseOwner = null;
    extensionPausePending = false;
  }

  function isMusic(info) {
    return info.category.toLowerCase() === "music" || / - topic$/i.test(info.channelName);
  }

  function hasSavedChannel(channelId) {
    return Boolean(channelId &&
      Object.prototype.hasOwnProperty.call(settings.alwaysPlayChannels, channelId));
  }

  async function pauseAtDeparture() {
    requestPlayerInfo();
    await settingsReadyPromise;
    if (!settingsReady || !settings.enabled) return;
    if (!isAway()) return;

    bindVideo();
    const videoId = getVideoId();
    if (!currentVideo || !playerInfo || !videoId || playerInfo.videoId !== videoId) return;
    if (isPictureInPicture(currentVideo) || isMusic(playerInfo)) return;
    if (hasSavedChannel(playerInfo.channelId)) return;
    if (currentVideo.paused) return;

    pauseOwner = { video: currentVideo, videoId };
    extensionPausePending = true;
    try {
      currentVideo.pause();
    } catch (error) {
      pauseOwner = null;
      extensionPausePending = false;
      console.warn("Auto Playback could not pause the video:", error);
    }
  }

  async function resumeIfOwned() {
    await settingsReadyPromise;
    if (!settingsReady || !settings.enabled || !pauseOwner) return;
    bindVideo();

    if (pauseOwner.video !== currentVideo || pauseOwner.videoId !== getVideoId()) {
      pauseOwner = null;
      extensionPausePending = false;
      return;
    }
    if (isPictureInPicture(currentVideo) || !currentVideo.paused) return;

    try {
      await currentVideo.play();
      pauseOwner = null;
      extensionPausePending = false;
    } catch (error) {
      console.warn("Auto Playback could not resume the video:", error);
    }
  }

  async function getChannelState() {
    requestPlayerInfo();
    await settingsReadyPromise;
    const videoId = getVideoId();
    if (!playerInfo || !videoId || playerInfo.videoId !== videoId) return null;
    return {
      videoId,
      channelId: playerInfo.channelId,
      channelName: playerInfo.channelName,
      isAlwaysPlay: hasSavedChannel(playerInfo.channelId)
    };
  }

  document.addEventListener(INFO_EVENT, handlePlayerInfo);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      void pauseAtDeparture();
    } else {
      void resumeIfOwned();
    }
  });

  for (const eventName of PAGE_EVENTS) {
    window.addEventListener(eventName, requestPlayerInfo);
  }

  window.addEventListener("blur", () => {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(() => {
      blurTimer = null;
      if (!document.hasFocus()) void pauseAtDeparture();
    }, 100);
  });

  window.addEventListener("focus", () => {
    clearTimeout(blurTimer);
    blurTimer = null;
    if (document.hasFocus()) void resumeIfOwned();
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (changes.enabled) {
      settings.enabled = typeof changes.enabled.newValue === "boolean"
        ? changes.enabled.newValue
        : true;
      if (settings.enabled && pauseOwner && !isAway()) {
        void resumeIfOwned();
      }
    }
    if (changes.alwaysPlayChannels) {
      const oldChannels = changes.alwaysPlayChannels.oldValue ?? {};
      settings.alwaysPlayChannels = changes.alwaysPlayChannels.newValue &&
        typeof changes.alwaysPlayChannels.newValue === "object" &&
        !Array.isArray(changes.alwaysPlayChannels.newValue)
        ? changes.alwaysPlayChannels.newValue
        : {};
      const oldValueIsSaved = playerInfo?.channelId &&
        Object.prototype.hasOwnProperty.call(oldChannels, playerInfo.channelId);
      if (pauseOwner && hasSavedChannel(playerInfo?.channelId) && !oldValueIsSaved) {
        void resumeIfOwned();
      }
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== "GET_CHANNEL") return false;
    getChannelState().then(sendResponse).catch((error) => {
      console.error("Auto Playback could not read channel details:", error);
      sendResponse(null);
    });
    return true;
  });

  bindVideo();
  requestPlayerInfo();
})();

(() => {
  const REQUEST_EVENT = "auto-playback:request-player-info";
  const INFO_EVENT = "auto-playback:player-info";
  const PAGE_EVENTS = ["yt-page-data-updated", "yt-navigate-finish", "yt-player-updated"];
  let lastInfo = "";

  function getUrlVideoId() {
    const url = new URL(location.href);
    return url.searchParams.get("v") ??
      url.pathname.match(/^\/(?:shorts|live|embed)\/([^/?#]+)/)?.[1] ??
      "";
  }

  function publishPlayerInfo(force = false) {
    try {
      const player = document.getElementById("movie_player");
      const response = player?.getPlayerResponse?.();
      const details = response?.videoDetails;
      if (!details) return;

      const info = {
        videoId: typeof details.videoId === "string" ? details.videoId : getUrlVideoId(),
        channelId: typeof details.channelId === "string" ? details.channelId : "",
        channelName: typeof details.author === "string" ? details.author : "",
        category: typeof response.microformat?.playerMicroformatRenderer?.category === "string"
          ? response.microformat.playerMicroformatRenderer.category
          : ""
      };
      if (!info.videoId) return;

      const serialized = JSON.stringify(info);
      if (!force && serialized === lastInfo) return;
      lastInfo = serialized;
      document.dispatchEvent(new CustomEvent(INFO_EVENT, { detail: serialized }));
    } catch (error) {
      console.warn("Auto Playback could not read player metadata:", error);
    }
  }

  document.addEventListener(REQUEST_EVENT, () => publishPlayerInfo(true));
  document.addEventListener("loadedmetadata", publishPlayerInfo, true);
  for (const eventName of PAGE_EVENTS) {
    window.addEventListener(eventName, publishPlayerInfo);
  }
})();

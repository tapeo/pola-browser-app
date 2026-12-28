export const MEDIA_SHIM = `(function () {
  if (window.__polaMediaShim) { return; }
  window.__polaMediaShim = true;
  var handlers = {};
  var meta = { title: '', artist: '', artwork: '' };
  var metaObj = null;
  var lastReport = '';
  var hadMedia = false;
  var lastActive = null;
  function post(payload) {
    try {
      var text = 'POLA_MEDIA:' + JSON.stringify(payload);
      if (text === lastReport) { return; }
      lastReport = text;
      window.postMessage(text, '*');
    } catch (e) {}
  }
  function readMeta() {
    if (!metaObj) { meta = { title: '', artist: '', artwork: '' }; return; }
    var art = '';
    try {
      var list = metaObj.artwork;
      if (list && list.length > 0) {
        for (var i = 0; i < list.length; i++) {
          var src = list[i].src;
          if (src && src.indexOf('blob:') !== 0) { art = src; break; }
        }
      }
    } catch (e) {}
    meta = {
      title: String(metaObj.title || ''),
      artist: String(metaObj.artist || ''),
      artwork: art
    };
  }
  try {
    var session = navigator.mediaSession;
    if (session) {
      var originalSet = session.setActionHandler.bind(session);
      session.setActionHandler = function (action, handler) {
        handlers[action] = handler || null;
        originalSet(action, handler);
      };
      var descriptor = Object.getOwnPropertyDescriptor(MediaSession.prototype, 'metadata');
      if (descriptor && descriptor.set) {
        Object.defineProperty(session, 'metadata', {
          configurable: true,
          get: function () { return metaObj; },
          set: function (value) {
            metaObj = value;
            readMeta();
            report();
            descriptor.set.call(session, value);
          }
        });
      }
      var playbackDescriptor = Object.getOwnPropertyDescriptor(MediaSession.prototype, 'playbackState');
      if (playbackDescriptor && playbackDescriptor.set) {
        Object.defineProperty(session, 'playbackState', {
          configurable: true,
          get: function () {
            return playbackDescriptor.get ? playbackDescriptor.get.call(session) : 'none';
          },
          set: function (value) {
            playbackDescriptor.set.call(session, value);
            report();
          }
        });
      }
    }
  } catch (e) {}
  function allMedia() {
    try {
      return Array.prototype.slice.call(document.querySelectorAll('video,audio'));
    } catch (e) {
      return [];
    }
  }
  function primary(options) {
    var list = allMedia();
    var best = null;
    var bestScore = -1;
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      var playing = !el.paused && !el.ended;
      if (options.videoOnly && el.tagName !== 'VIDEO') { continue; }
      if (options.playingOnly && !playing) { continue; }
      var area = 0;
      try {
        var rect = el.getBoundingClientRect();
        area = rect.width * rect.height;
      } catch (e) {}
      var score = (playing ? 1e12 : 0) + (el === lastActive ? 1e11 : 0) + area + (el.currentTime || 0);
      if (score > bestScore) {
        bestScore = score;
        best = el;
      }
    }
    return best;
  }
  function isPlaying(el) {
    return !!el && !el.paused && !el.ended;
  }
  function isStream(el) {
    try { return !!el && el.srcObject instanceof MediaStream; } catch (e) { return false; }
  }
  function playbackState() {
    try {
      var session = navigator.mediaSession;
      return session ? String(session.playbackState || 'none') : 'none';
    } catch (e) { return 'none'; }
  }
  function report() {
    var el = primary({ videoOnly: false, playingOnly: true });
    if (el) { lastActive = el; }
    if (!el) { el = primary({ videoOnly: false, playingOnly: false }); }
    var playing = isPlaying(el);
    var hasVideo = false;
    if (el && el.tagName === 'VIDEO') { hasVideo = true; }
    var canPlayPause = false;
    if (el) {
      canPlayPause = !isStream(el);
    } else {
      var state = playbackState();
      canPlayPause = !!(handlers.play && handlers.pause) && state !== 'none';
      if (canPlayPause) { playing = state === 'playing'; }
    }
    var duration = null;
    if (el) {
      try {
        if (isFinite(el.duration) && el.duration > 0) { duration = el.duration; }
      } catch (e) {}
    }
    var sound = false;
    if (el) {
      try { sound = !el.muted && el.volume > 0; } catch (e) {}
    }
    var pictureInPicture = false;
    try { pictureInPicture = !!document.pictureInPictureElement; } catch (e) {}
    readMeta();
    var hasMedia = !!(el || meta.title || meta.artist || meta.artwork);
    if (hasMedia || handlers.previoustrack || handlers.nexttrack) {
      hadMedia = true;
    }
    post({
      title: meta.title || document.title || '',
      artist: meta.artist || '',
      artwork: meta.artwork || '',
      playing: playing,
      hasVideo: hasVideo,
      canPlayPause: canPlayPause,
      canPrev: !!handlers.previoustrack,
      canNext: !!handlers.nexttrack,
      hasElement: !!el,
      hasMedia: hasMedia,
      sound: sound,
      duration: duration,
      pictureInPicture: pictureInPicture
    });
  }
  function pauseAll() {
    var list = allMedia();
    for (var i = 0; i < list.length; i++) {
      if (isStream(list[i])) { continue; }
      if (!list[i].paused) { try { list[i].pause(); } catch (e) {} }
    }
  }
  function playPrimary() {
    var el = primary({ videoOnly: false, playingOnly: false });
    if (el) {
      try {
        var result = el.play();
        if (result && result.catch) { result.catch(function () {}); }
      } catch (e) {}
    }
  }
  document.addEventListener('pola-media-cmd', function (event) {
    var cmd = event.detail;
    if (cmd === 'playpause') {
      var playingEl = primary({ videoOnly: false, playingOnly: true });
      if (playingEl) {
        lastActive = playingEl;
        if (isStream(playingEl)) { return; }
        pauseAll();
        return;
      }
      var any = primary({ videoOnly: false, playingOnly: false });
      if (any) {
        if (isStream(any)) { return; }
        playPrimary();
        return;
      }
      if (playbackState() === 'playing') {
        if (handlers.pause) { try { handlers.pause(); } catch (e) {} }
      } else if (handlers.play) {
        try { handlers.play(); } catch (e) {}
      }
      return;
    }
    if (cmd === 'pause') {
      pauseAll();
      return;
    }
    if (cmd === 'next') {
      if (handlers.nexttrack) { try { handlers.nexttrack(); } catch (e) {} }
      return;
    }
    if (cmd === 'prev') {
      if (handlers.previoustrack) { try { handlers.previoustrack(); } catch (e) {} }
      return;
    }
  }, true);
  var intervalStarted = false;
  var titleWatched = false;
  function startBackgroundWork() {
    if (!intervalStarted) {
      intervalStarted = true;
      setInterval(function () {
        if (!hadMedia) { return; }
        report();
      }, 2000);
    }
    if (!titleWatched) {
      titleWatched = true;
      try {
        var titleEl = document.querySelector('title');
        if (titleEl) {
          new MutationObserver(function () { if (hadMedia) { report(); } }).observe(titleEl, { childList: true, subtree: true, characterData: true });
        }
      } catch (e) {}
    }
  }
  var events = ['play', 'playing', 'pause', 'ended', 'volumechange', 'loadedmetadata', 'emptied', 'durationchange', 'enterpictureinpicture', 'leavepictureinpicture'];
  for (var e = 0; e < events.length; e++) {
    document.addEventListener(events[e], function () { report(); startBackgroundWork(); }, true);
  }
  document.addEventListener('visibilitychange', function () { if (hadMedia) { report(); } }, true);
  document.addEventListener('DOMContentLoaded', function () {
    if (metaObj || handlers.previoustrack || handlers.nexttrack) {
      report();
    } else {
      try {
        if (document.querySelector('video,audio')) { report(); }
      } catch (e) {}
    }
    if (hadMedia) { startBackgroundWork(); }
  }, true);
  if (metaObj || handlers.previoustrack || handlers.nexttrack) {
    report();
    startBackgroundWork();
  }
})()`

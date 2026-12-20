'use strict';

// The host shares one invite, the guest shares one reply. Each contains
// one data-only session description, including its gathered ICE candidates.
// STUN discovers a public address. No game messages or codes go through it.
(() => {
  const stunServer = { urls: 'stun:stun.l.google.com:19302' };
  const maxCode = 65536,
    maxMessage = 2048;
  const encoder = new TextEncoder();
  const unavailable = 'Direct play needs WebRTC. Try an online room instead.';
  const failed = 'Direct connection failed. Try a fresh invite or use an online room.';
  const lost = 'The other player disconnected.';
  const malformed = 'This code is incomplete or damaged. Copy the entire code again.';
  const fits = (s) =>
    typeof s === 'string' && s.length <= maxMessage && encoder.encode(s).length <= maxMessage;

  function validSDP(sdp) {
    // Reject media, extra streams, and oversized descriptions before handing
    // an untrusted pasted code to the browser's session parser.
    return (
      sdp.startsWith('v=0\r\n') &&
      /^(?:[\x20-\x7e]+\r\n)+$/.test(sdp) &&
      sdp.split('\nm=').length === 2 &&
      /^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(sdp) &&
      /^a=sctp-port:\d+\r?$/m.test(sdp) &&
      /^a=fingerprint:sha-256 (?:[\da-f]{2}:){31}[\da-f]{2}\r?$/im.test(sdp) &&
      /^a=ice-ufrag:\S+/m.test(sdp) &&
      /^a=ice-pwd:\S+/m.test(sdp) &&
      /^a=candidate:/m.test(sdp) &&
      sdp.split('\na=candidate:').length <= 65
    );
  }
  function encode(key, local) {
    if (!/^a=candidate:/m.test(local.sdp)) throw new Error('No network address found. Try an online room.');
    if (!validSDP(local.sdp)) throw new Error(unavailable);
    const data = btoa(local.sdp).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    const code = 'FP1-' + (local.type === 'offer' ? 'H-' : 'J-') + key + '-' + data;
    if (code.length > maxCode) throw new Error(unavailable);
    return code;
  }
  function decode(text, type) {
    if (typeof text !== 'string' || text.length > maxCode) throw new Error(malformed);
    const parts = /^FP1-([HJ])-([a-f0-9]{24})-([\w-]+)$/.exec(text.replace(/\s/g, ''));
    if (!parts) throw new Error(malformed);
    const offer = type === 'offer';
    if (parts[1] !== (offer ? 'H' : 'J')) {
      throw new Error(offer ? 'Paste the host’s invite code.' : 'Paste the guest’s reply code.');
    }
    let sdp;
    try {
      sdp = atob(parts[3].replaceAll('-', '+').replaceAll('_', '/'));
    } catch {
      throw new Error(malformed);
    }
    if (!validSDP(sdp)) throw new Error(malformed);
    return { key: parts[2], description: { type, sdp } };
  }

  window.DirectLink = class DirectLink {
    constructor({ onCode, onOpen, onMessage, onError, stun = true }) {
      this.events = { onCode, onOpen, onMessage, onError };
      this.stun = stun;
      this.link = null;
    }
    close() {
      const link = this.link;
      if (!link) return;
      this.link = null;
      clearTimeout(link.timer);
      link.cancel(false);
      link.finishGather?.();
      link.channel?.close();
      link.pc.close();
    }
    fail(link, message) {
      if (this.link !== link) return;
      this.close();
      this.events.onError(message);
    }
    timeout(link, ms, message) {
      clearTimeout(link.timer);
      link.timer = setTimeout(() => this.fail(link, message), ms);
    }
    channel(link, channel) {
      if (
        this.link !== link ||
        link.channel ||
        channel.label !== 'flashpoint' ||
        !channel.ordered ||
        channel.maxRetransmits != null ||
        channel.maxPacketLifeTime != null
      ) {
        channel.close();
        return;
      }
      link.channel = channel;
      const open = () => {
        if (this.link !== link || link.open) return;
        link.open = true;
        clearTimeout(link.timer);
        this.events.onOpen();
      };
      channel.onopen = open;
      channel.onclose = channel.onerror = () => this.fail(link, lost);
      channel.onmessage = (event) => {
        if (this.link !== link) return;
        if (!fits(event.data)) return this.fail(link, 'Invalid game message. Connection closed.');
        this.events.onMessage(event.data);
      };
      if (channel.readyState === 'open') open();
    }
    async start(invite) {
      this.close();
      let pc;
      try {
        pc = new RTCPeerConnection({ iceServers: this.stun ? [stunServer] : [] });
      } catch {
        this.events.onError(unavailable);
        return false;
      }
      const link = (this.link = { pc, key: invite?.key });
      // Closing an RTCPeerConnection can leave its pending WebRTC promises
      // unresolved. Exiting the online menu must also settle the UI request.
      link.closed = new Promise((resolve) => {
        link.cancel = resolve;
      });
      pc.onconnectionstatechange = () => {
        if (this.link !== link) return;
        switch (pc.connectionState) {
          case 'failed':
          case 'closed':
            this.fail(link, link.open ? lost : failed);
            break;
          case 'disconnected':
            if (link.open) this.timeout(link, 8000, lost);
            break;
          case 'connected':
            if (link.open) clearTimeout(link.timer);
        }
      };
      return Promise.race([link.closed, this.describe(link, invite)]);
    }
    async describe(link, invite) {
      const { pc } = link;
      let message = invite ? malformed : failed;
      try {
        if (invite) {
          pc.ondatachannel = (event) => this.channel(link, event.channel);
          await pc.setRemoteDescription(invite.description);
        } else {
          // A reply belongs to one specific invite. Catch old clipboard
          // contents before committing the answer to the pending offer.
          link.key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) =>
            b.toString(16).padStart(2, '0'),
          ).join('');
          this.channel(link, pc.createDataChannel('flashpoint', { ordered: true }));
        }
        message = failed;
        const description = invite ? await pc.createAnswer() : await pc.createOffer();
        await pc.setLocalDescription(description);
        if (this.link !== link) return false;
        if (pc.iceGatheringState !== 'complete') {
          // Send a single code, even on a network where the STUN request
          // times out but local candidates are still usable.
          await new Promise((resolve) => {
            const finish = () => {
              clearTimeout(timer);
              pc.onicegatheringstatechange = null;
              link.finishGather = null;
              resolve();
            };
            const timer = setTimeout(finish, 6000);
            link.finishGather = finish;
            pc.onicegatheringstatechange = () => {
              if (pc.iceGatheringState === 'complete') finish();
            };
          });
        }
        if (this.link !== link) return false;
      } catch {
        this.fail(link, message);
        return false;
      }
      let code;
      try {
        code = encode(link.key, pc.localDescription);
      } catch (e) {
        this.fail(link, e.message);
        return false;
      }
      link.waiting = !invite;
      this.timeout(link, 180000, 'Direct invite timed out. Create a fresh invite.');
      this.events.onCode(code);
      return true;
    }
    async host() {
      return this.start(null);
    }
    async join(code) {
      let invite;
      try {
        invite = decode(code, 'offer');
      } catch (e) {
        this.events.onError(e.message);
        return false;
      }
      return this.start(invite);
    }
    async accept(code) {
      const link = this.link;
      if (!link?.waiting) {
        this.events.onError('Create an invite before accepting a reply.');
        return false;
      }
      let answer;
      try {
        answer = decode(code, 'answer');
        if (answer.key !== link.key) throw new Error('That reply belongs to a different invite.');
      } catch (e) {
        this.events.onError(e.message);
        return false;
      }
      link.waiting = false;
      try {
        await Promise.race([link.closed, link.pc.setRemoteDescription(answer.description)]);
      } catch {
        this.fail(link, malformed);
        return false;
      }
      if (this.link !== link) return false;
      if (!link.open) this.timeout(link, 25000, failed);
      return true;
    }
    send(text) {
      const link = this.link,
        ch = link?.channel;
      if (!link?.open || ch?.readyState !== 'open' || !fits(text)) return false;
      if (ch.bufferedAmount > 512 * 1024) {
        this.fail(link, 'The connection fell too far behind. Please reconnect.');
        return false;
      }
      try {
        ch.send(text);
        return true;
      } catch {
        this.fail(link, lost);
        return false;
      }
    }
  };
})();

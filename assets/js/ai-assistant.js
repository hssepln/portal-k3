
/* ============================================================
   AI ASSISTANT K3LK - FRONTEND
   Versi revisi: History, Private Image, Hybrid AI
   ============================================================ */

(() => {
  'use strict';

  const $ = id => document.getElementById(id);

  let session = null;
  let currentChatId = null;
  let selectedImageData = '';
  let selectedImageName = '';
  let gatewayReady = false;
  let sending = false;
  let switchingChat = false;
  let creatingChat = false;

  // ==========================================================
  // API
  // ==========================================================

  async function api(payload) {
    if (typeof callApi !== 'function') {
      throw new Error('Modul app.js portal belum termuat.');
    }

    return await callApi(payload);
  }

  // ==========================================================
  // TAMPILKAN PESAN
  // ==========================================================

  function addMessage(text, who, meta, imageUrl) {
    const box = $('chatBox');
    if (!box) return null;

    const el = document.createElement('div');

    el.className = who === 'user'
      ? 'ai-user-msg'
      : 'ai-assistant-msg';

    if (who !== 'user') {
      const label = document.createElement('b');
      label.textContent = 'AI K3LK';
      el.appendChild(label);
    }

    if (imageUrl) {
      const img = document.createElement('img');

      img.src = imageUrl;
      img.alt = 'Lampiran gambar';
      img.loading = 'lazy';
      img.style.maxWidth = '220px';
      img.style.maxHeight = '180px';
      img.style.objectFit = 'contain';
      img.style.display = 'block';
      img.style.marginTop = '8px';
      img.style.borderRadius = '10px';

      el.appendChild(img);
    }

    if (text) {
      const p = document.createElement('p');
      p.textContent = text;
      p.style.margin = '5px 0 0';
      el.appendChild(p);
    }

    if (meta) {
      const m = document.createElement('div');
      m.className = 'ai-meta';
      m.textContent = meta;
      el.appendChild(m);
    }

    box.appendChild(el);
    box.scrollTop = box.scrollHeight;

    return el;
  }

  function showNotice(message) {
    addMessage(message, 'assistant');
  }

  // ==========================================================
  // TOMBOL KIRIM
  // ==========================================================

  function updateSendButton() {
    const btn = $('sendBtn');
    if (!btn) return;

    btn.disabled =
      sending ||
      switchingChat ||
      !gatewayReady ||
      !session ||
      !session.token;

    btn.textContent = sending
      ? 'Memproses...'
      : 'Kirim pertanyaan ↗';
  }

  // ==========================================================
  // STATUS GATEWAY
  // ==========================================================

  async function checkStatus() {
    if (!session || !session.token) {
      gatewayReady = false;

      if ($('statusBadge')) {
        $('statusBadge').textContent = 'Belum login';
      }

      if ($('providerInfo')) {
        $('providerInfo').textContent =
          'Silakan login melalui aplikasi utama.';
      }

      updateSendButton();
      return;
    }

    try {
      const r = await api({
        action: 'ai_status'
      });

      if (!r || r.status !== 'success') {
        throw new Error(
          r?.message || 'Gagal membaca status gateway.'
        );
      }

      gatewayReady = !!(
        r.openaiConfigured ||
        r.geminiConfigured
      );

      if ($('statusBadge')) {
        $('statusBadge').textContent = gatewayReady
          ? 'Gateway terhubung'
          : 'API belum dikonfigurasi';
      }

      if ($('providerInfo')) {
        $('providerInfo').textContent =
          'OpenAI: ' +
          (r.openaiConfigured ? 'siap' : 'belum diatur') +
          ' · Gemini: ' +
          (r.geminiConfigured ? 'siap' : 'belum diatur') +
          ' · Model: ' +
          (r.openaiModel || '-') +
          ' / ' +
          (r.geminiModel || '-');
      }

      if (!gatewayReady) {
        showNotice(
          'API OpenAI dan Gemini belum dikonfigurasi. ' +
          'Silakan periksa Script Properties.'
        );
      }

    } catch (e) {
      gatewayReady = false;

      if ($('statusBadge')) {
        $('statusBadge').textContent = 'Gateway belum siap';
      }

      if ($('providerInfo')) {
        $('providerInfo').textContent = e.message;
      }

      showNotice('Koneksi AI bermasalah: ' + e.message);
    }

    updateSendButton();
  }

  // ==========================================================
  // BERSIHKAN PREVIEW GAMBAR
  // ==========================================================

  function clearSelectedImage() {
    selectedImageData = '';
    selectedImageName = '';

    if ($('imageInput')) {
      $('imageInput').value = '';
    }

    if ($('imagePreview')) {
      $('imagePreview').innerHTML = '';
    }
  }

  // ==========================================================
  // KOMPRESI GAMBAR
  // ==========================================================

  async function compressImage(file) {
    if (!file || !file.type.startsWith('image/')) {
      throw new Error('File harus berupa gambar.');
    }

    if (![
      'image/jpeg',
      'image/png',
      'image/webp'
    ].includes(file.type)) {
      throw new Error('Gunakan JPG, PNG, atau WebP.');
    }

    const sourceUrl = URL.createObjectURL(file);

    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => resolve(image);
        image.onerror = () => {
          reject(new Error('Gagal membaca gambar.'));
        };

        image.src = sourceUrl;
      });

      const maxDimension = 1600;

      const scale = Math.min(
        1,
        maxDimension / Math.max(img.width, img.height)
      );

      const canvas = document.createElement('canvas');

      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext('2d');

      if (!ctx) {
        throw new Error('Browser tidak mendukung kompresi gambar.');
      }

      ctx.drawImage(
        img,
        0,
        0,
        canvas.width,
        canvas.height
      );

      const dataUrl = canvas.toDataURL(
        'image/jpeg',
        0.78
      );

      const approximateBytes = Math.ceil(
        (dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4
      );

      if (approximateBytes > 3 * 1024 * 1024) {
        throw new Error(
          'Gambar masih terlalu besar setelah dikompres.'
        );
      }

      return dataUrl;

    } finally {
      URL.revokeObjectURL(sourceUrl);
    }
  }

  // ==========================================================
  // PILIH GAMBAR
  // ==========================================================

  async function readSelectedImage(file) {
    if (!file) return;

    selectedImageData = await compressImage(file);

    selectedImageName =
      file.name.replace(/\.[^.]+$/, '') + '.jpg';

    const preview = $('imagePreview');

    if (!preview) return;

    preview.innerHTML = '';

    const img = document.createElement('img');

    img.src = selectedImageData;
    img.alt = 'Pratinjau gambar';
    img.style.maxWidth = '180px';
    img.style.maxHeight = '140px';
    img.style.objectFit = 'contain';
    img.style.borderRadius = '10px';

    preview.appendChild(img);

    const remove = document.createElement('button');

    remove.type = 'button';
    remove.className =
      'btn btn-sm btn-outline-danger ms-2';

    remove.textContent = 'Hapus gambar';

    remove.addEventListener(
      'click',
      clearSelectedImage
    );

    preview.appendChild(remove);
  }

  // ==========================================================
  // DAFTAR RIWAYAT
  // ==========================================================

  async function loadChatHistory() {
    const list = $('chatHistoryList');

    if (!list) return [];

    list.textContent = 'Memuat riwayat...';

    const r = await api({
      action: 'ai_list_chats'
    });

    if (!r || r.status !== 'success') {
      throw new Error(
        r?.message || 'Gagal memuat riwayat chat.'
      );
    }

    const chats = r.chats || [];

    list.innerHTML = '';

    if (!chats.length) {
      list.textContent = 'Belum ada riwayat percakapan.';
      return [];
    }

    chats.forEach(chat => {
      const btn = document.createElement('button');

      btn.type = 'button';
      btn.className = 'ai-history-item';
      btn.textContent = chat.title || 'Percakapan';

      if (chat.chatId === currentChatId) {
        btn.classList.add('active');
      }

      btn.addEventListener('click', async () => {
        if (sending || switchingChat) return;

        try {
          await openChat(chat.chatId);
        } catch (e) {
          showNotice(
            'Gagal membuka riwayat: ' + e.message
          );
        }
      });

      list.appendChild(btn);
    });

    return chats;
  }

  // ==========================================================
  // AMBIL FOTO LAMA DARI DRIVE PRIVAT
  // ==========================================================

  async function getPrivateImage(chatId, imageId) {
    if (!imageId) return '';

    const r = await api({
      action: 'ai_get_image',
      chatId: chatId,
      imageId: imageId
    });

    if (!r || r.status !== 'success' || !r.dataUrl) {
      throw new Error(
        r?.message || 'Foto tidak dapat ditampilkan.'
      );
    }

    return r.dataUrl;
  }

  // ==========================================================
  // BUKA CHAT LAMA
  // ==========================================================

  async function openChat(chatId) {
    if (sending || switchingChat) return;

    switchingChat = true;
    updateSendButton();

    try {
      const r = await api({
        action: 'ai_get_chat',
        chatId: chatId
      });

      if (!r || r.status !== 'success') {
        throw new Error(
          r?.message || 'Gagal membuka percakapan.'
        );
      }

      currentChatId = chatId;

      $('chatBox').innerHTML = '';

      const messages = r.messages || [];

      if (!messages.length) {
        addMessage(
          'Belum ada pesan dalam percakapan ini.',
          'assistant'
        );
      }

      for (const msg of messages) {
        const who = msg.role === 'USER'
          ? 'user'
          : 'assistant';

        const meta = msg.provider
          ? msg.provider.toUpperCase() +
            ' · ' + (msg.model || '-')
          : '';

        let imageUrl = '';

        if (msg.imageId) {
          try {
            imageUrl = await getPrivateImage(
              chatId,
              msg.imageId
            );
          } catch (imageError) {
            console.warn(
              'Foto riwayat tidak dapat dimuat:',
              imageError
            );
          }
        }

        addMessage(
          msg.message,
          who,
          meta,
          imageUrl
        );

        if (msg.imageId && !imageUrl) {
          const warning = document.createElement('small');

          warning.textContent =
            'Lampiran foto tidak dapat dimuat.';

          warning.style.display = 'block';
          warning.style.marginTop = '6px';
          warning.style.color = '#b36b00';

          $('chatBox').lastElementChild?.appendChild(warning);
        }
      }

      clearSelectedImage();

      await loadChatHistory();

    } finally {
      switchingChat = false;
      updateSendButton();
    }
  }

  // ==========================================================
  // CHAT BARU
  // ==========================================================

  async function createNewChat() {
    if (creatingChat) return null;

    creatingChat = true;

    try {
      const r = await api({
        action: 'ai_create_chat',
        title: 'Percakapan baru'
      });

      if (!r || r.status !== 'success' || !r.chatId) {
        throw new Error(
          r?.message || 'Gagal membuat percakapan baru.'
        );
      }

      currentChatId = r.chatId;

      $('chatBox').innerHTML = '';

      addMessage(
        'Selamat datang di AI Assistant K3LK. ' +
        'Silakan masukkan pertanyaan atau unggah gambar ' +
        'untuk dianalisis.',
        'assistant'
      );

      clearSelectedImage();

      await loadChatHistory();

      return r.chatId;

    } finally {
      creatingChat = false;
    }
  }

  // ==========================================================
  // KIRIM PESAN
  // ==========================================================

  async function sendMessage(event) {
    event.preventDefault();

    if (sending || switchingChat) return;

    const message = $('messageInput').value.trim();

    if (!message && !selectedImageData) return;

    if (!session || !session.token || !gatewayReady) {
      showNotice(
        'AI belum siap. Periksa koneksi dan status gateway.'
      );
      return;
    }

    sending = true;
    updateSendButton();

    try {
      if (!currentChatId) {
        await createNewChat();
      }

      const imageForSend = selectedImageData;
      const imageNameForSend = selectedImageName;

      const userText = message ||
        'Mohon analisis gambar ini.';

      addMessage(
        userText,
        'user',
        '',
        imageForSend
      );

      $('messageInput').value = '';

      if ($('charCount')) {
        $('charCount').textContent = '0 / 12000';
      }

      clearSelectedImage();

      const wait = addMessage(
        'Sedang memproses permintaan...',
        'assistant'
      );

      if (wait) {
        wait.classList.add('ai-typing');
      }

      try {
        const r = await api({
          action: 'ai_chat',
          chatId: currentChatId,
          message: message,
          imageData: imageForSend,
          imageName: imageNameForSend,
          task: imageForSend
            ? 'analisis_foto'
            : $('taskSelect').value,
          provider: $('providerSelect').value
        });

        if (r?.status === 'unauthorized') {
          throw new Error(
            'Sesi login berakhir. Silakan login ulang.'
          );
        }

        if (!r || r.status !== 'success') {
          throw new Error(
            r?.message || 'AI gagal memproses permintaan.'
          );
        }

        if (wait) wait.remove();

        addMessage(
          r.answer,
          'assistant',
          (r.provider || '').toUpperCase() +
          ' · ' + (r.model || '-') +
          (r.fallback ? ' · fallback aktif' : '')
        );

        if (r.chatId) {
          currentChatId = r.chatId;
        }

        await loadChatHistory();

      } catch (err) {
        if (wait) wait.remove();

        showNotice(
          'Terjadi kendala: ' +
          (err.message || String(err))
        );

        try {
          await loadChatHistory();
        } catch (historyError) {
          console.warn(historyError);
        }
      }

    } catch (err) {
      showNotice(
        'Gagal menyiapkan percakapan: ' + err.message
      );

    } finally {
      sending = false;
      updateSendButton();

      if ($('messageInput')) {
        $('messageInput').focus();
      }
    }
  }

  // ==========================================================
  // INISIALISASI HALAMAN
  // ==========================================================

  async function initializePage(user) {
    session = user;

    await checkStatus();

    if (!session || !session.token) return;

    try {
      const chats = await loadChatHistory();

      // Buka chat terakhir jika tersedia.
      // Tidak membuat chat baru setiap kali halaman dibuka.

      if (chats.length) {
        await openChat(chats[0].chatId);
      } else {
        await createNewChat();
      }

    } catch (e) {
      showNotice(
        'Gagal memuat riwayat percakapan: ' + e.message
      );
    }

    updateSendButton();
  }

  // ==========================================================
  // EVENT LISTENER
  // ==========================================================

  document.addEventListener('DOMContentLoaded', () => {
    if (typeof initPage !== 'function') {
      if ($('statusBadge')) {
        $('statusBadge').textContent = 'Aplikasi belum siap';
      }

      if ($('providerInfo')) {
        $('providerInfo').textContent =
          'app.js tidak ditemukan. Periksa lokasi file portal.';
      }

      return;
    }

    initPage('ai-assistant', user => {
      initializePage(user).catch(e => {
        showNotice(
          'Gagal menginisialisasi AI: ' + e.message
        );
      });
    });

    if ($('chatForm')) {
      $('chatForm').addEventListener(
        'submit',
        sendMessage
      );
    }

    if ($('messageInput')) {
      $('messageInput').addEventListener('input', () => {
        if ($('charCount')) {
          $('charCount').textContent =
            $('messageInput').value.length + ' / 12000';
        }
      });
    }

    if ($('newChatBtn')) {
      $('newChatBtn').addEventListener('click', async () => {
        if (sending || switchingChat || creatingChat) return;

        try {
          await createNewChat();
        } catch (e) {
          showNotice(
            'Gagal membuat chat baru: ' + e.message
          );
        }
      });
    }

    if ($('imageInput')) {
      $('imageInput').addEventListener('change', async event => {
        try {
          await readSelectedImage(event.target.files[0]);
        } catch (e) {
          clearSelectedImage();
          showNotice(e.message);
        }
      });
    }
  });

})();

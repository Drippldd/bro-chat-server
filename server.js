const io = require('socket.io')(process.env.PORT || 3000, {
  cors: { origin: "*" }
});

let users = []; // Список всех, кто зашел в приложение
let typingUsers = {}; // { socketId: { target, timeout } }

io.on('connection', (socket) => {
  console.log('🟢 Новый Бро в сети! ID:', socket.id);

  // === РЕГИСТРАЦИЯ/ВХОД ПОЛЬЗОВАТЕЛЯ ===
  socket.on('register_user', (userData) => {
    socket.userName = userData.name;
    socket.userPhone = userData.phone;
    socket.userId = userData.id;
    
    const existingUser = users.find(u => u.name === userData.name);
    if (!existingUser) {
      users.push({ 
        name: userData.name, 
        phone: userData.phone,
        id: socket.id,
        userId: userData.id,
        online: true
      });
      console.log(`✅ Пользователь ${userData.name} добавлен в сеть`);
    } else {
      existingUser.id = socket.id;
      existingUser.online = true;
      console.log(`🔄 Пользователь ${userData.name} переподключился`);
    }
    
    io.emit('update_user_list', users);
  });

  // === ОБНОВЛЕНИЕ ДАННЫХ ПОЛЬЗОВАТЕЛЯ ===
  socket.on('update_user', (userData) => {
    const user = users.find(u => u.phone === userData.phone);
    if (user) {
      const oldName = user.name;
      user.name = userData.name;
      socket.userName = userData.name;
      console.log(`✏️ Пользователь сменил ник с ${oldName} на ${userData.name}`);
      io.emit('update_user_list', users);
    }
  });

  // === ПЕРЕСЫЛКА ЛИЧНОГО СООБЩЕНИЯ ===
  socket.on('send_msg', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    
    if (targetUser) {
      const msgWithId = {
        ...data,
        msgId: Date.now(),
        timestamp: new Date().toISOString()
      };
      
      io.to(targetUser.id).emit('receive_msg', msgWithId);
      socket.emit('msg_delivered', { msgId: msgWithId.msgId, target: data.target });
      console.log(`📨 Сообщение от ${data.author} → ${data.target}`);
    } else {
      socket.emit('msg_undelivered', { target: data.target });
      console.log(`⚠️ Сообщение от ${data.author} → ${data.target} (оффлайн)`);
    }
  });

  // === ОТМЕТКА О ПРОЧТЕНИИ ===
  socket.on('read_receipt', (data) => {
    const readerUser = users.find(u => u.name === data.reader);
    if (readerUser) {
      socket.broadcast.emit('read_receipt_ack', {
        chatId: data.chatId,
        reader: data.reader,
        msgId: data.msgId
      });
      console.log(`👁️ ${data.reader} прочитал сообщение`);
    }
  });

  // === ПОЛЬЗОВАТЕЛЬ ПЕЧАТАЕТ ===
  socket.on('typing', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      if (typingUsers[socket.id]) {
        clearTimeout(typingUsers[socket.id].timeout);
      }
      
      io.to(targetUser.id).emit('user_typing', {
        author: data.author,
        isTyping: true
      });
      
      typingUsers[socket.id] = {
        target: data.target,
        timeout: setTimeout(() => {
          io.to(targetUser.id).emit('user_typing', {
            author: data.author,
            isTyping: false
          });
          delete typingUsers[socket.id];
        }, 3000)
      };
    }
  });

  // === ЗАПРОС В ДРУЗЬЯ ===
  socket.on('friend_request', (data) => {
    const targetUser = users.find(u => u.name === data.to);
    if (targetUser) {
      io.to(targetUser.id).emit('friend_request_received', {
        from: data.from,
        to: data.to
      });
      console.log(`🤝 Заявка в друзья от ${data.from} → ${data.to}`);
    }
  });

  // === ОТВЕТ НА ЗАЯВКУ ===
  socket.on('friend_request_response', (data) => {
    const targetUser = users.find(u => u.name === data.to);
    if (targetUser) {
      io.to(targetUser.id).emit('friend_request_responded', {
        from: data.from,
        to: data.to,
        accepted: data.accepted
      });
      console.log(`📌 ${data.from} ${data.accepted ? 'принял' : 'отклонил'} заявку от ${data.to}`);
    }
  });

  // === НОВЫЙ ПОСТ НА СТЕНЕ ===
  socket.on('wall_post', (data) => {
    socket.broadcast.emit('new_wall_post', {
      author: data.author,
      postId: data.postId,
      preview: data.text.slice(0, 50)
    });
    console.log(`📝 Новый пост на стене от ${data.author}`);
  });

  // === ЛАЙК НА ПОСТЕ ===
  socket.on('wall_like', (data) => {
    socket.broadcast.emit('wall_like_update', {
      postId: data.postId,
      author: data.author,
      liker: data.liker,
      likes: data.likes
    });
  });

  // === КОММЕНТАРИЙ ===
  socket.on('wall_comment', (data) => {
    socket.broadcast.emit('wall_comment_update', {
      postId: data.postId,
      author: data.author,
      commentAuthor: data.commentAuthor,
      comment: data.comment,
      commentsCount: data.commentsCount
    });
  });

  // === РЕПОСТ ===
  socket.on('repost', (data) => {
    socket.broadcast.emit('repost_update', {
      postId: data.postId,
      author: data.author,
      reposter: data.reposter
    });
    console.log(`🔄 ${data.reposter} репостнул пост ${data.author}`);
  });

  // === КИДАЛОВО (обновление долга) ===
  socket.on('debt_update', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      io.to(targetUser.id).emit('debt_notification', {
        from: data.from,
        amount: data.amount,
        action: data.action
      });
      console.log(`💸 ${data.from} обновил долг с ${data.target}: ${data.action}`);
    }
  });

  // === СИНХРОН (общий плейлист) ===
  socket.on('sync_playlist', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      io.to(targetUser.id).emit('sync_playlist_start', {
        from: data.from,
        trackUrl: data.trackUrl,
        active: data.active
      });
      console.log(`🎵 ${data.from} ${data.active ? 'запустил' : 'остановил'} синхрон с ${data.target}`);
    }
  });

  // === ОТКЛЮЧЕНИЕ ===
  socket.on('disconnect', () => {
    const disconnectedUser = users.find(u => u.id === socket.id);
    if (disconnectedUser) {
      disconnectedUser.online = false;
    }
    users = users.filter(u => u.id !== socket.id);
    io.emit('update_user_list', users);
    console.log(`🔴 Бро ${socket.userName || socket.id} покинул чат`);
    console.log(`📊 В сети сейчас: ${users.length} человек`);
  });
});

// Статистика каждые 30 секунд
setInterval(() => {
  if (users.length > 0) {
    console.log(`📊 Статус сервера: ${users.length} пользователей в сети`);
    console.log(`👥 Список: ${users.map(u => u.name).join(', ')}`);
  }
}, 30000);

console.log(`🚀 Сервер БРО запущен на порту ${process.env.PORT || 3000}`);


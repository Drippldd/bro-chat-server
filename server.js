const io = require('socket.io')(process.env.PORT || 3000, {
  cors: { origin: "*" }
});

let users = [];
let typingUsers = {};

io.on('connection', (socket) => {
  console.log('🟢 Новый Бро в сети! ID:', socket.id);

  // === РЕГИСТРАЦИЯ ===
  socket.on('register_user', (userData) => {
    socket.userName = userData.name;
    socket.userPhone = userData.phone;
    
    const existingUser = users.find(u => u.name === userData.name);
    if (!existingUser) {
      users.push({ 
        name: userData.name, 
        phone: userData.phone,
        id: socket.id,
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

  // === ОБНОВЛЕНИЕ ПРОФИЛЯ ===
  socket.on('update_user', (userData) => {
    const user = users.find(u => u.phone === userData.phone);
    if (user) {
      user.name = userData.name;
      socket.userName = userData.name;
      io.emit('update_user_list', users);
    }
  });

  // === ОТПРАВКА СООБЩЕНИЯ ===
  socket.on('send_msg', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      const msgWithId = {
        ...data,
        msgId: Date.now(),
        timestamp: new Date().toISOString()
      };
      io.to(targetUser.id).emit('receive_msg', msgWithId);
      socket.emit('msg_delivered', { msgId: msgWithId.msgId });
      console.log(`📨 ${data.author} → ${data.target}: ${data.text.substring(0, 30)}`);
    } else {
      socket.emit('msg_undelivered', { target: data.target });
      console.log(`⚠️ ${data.target} не в сети`);
    }
  });

  // === ПРОЧТЕНИЕ СООБЩЕНИЯ ===
  socket.on('read_receipt', (data) => {
    const reader = users.find(u => u.name === data.reader);
    if (reader) {
      socket.broadcast.emit('read_receipt_ack', {
        chatId: data.chatId,
        reader: data.reader,
        msgId: data.msgId
      });
    }
  });

  // === ПЕЧАТАЕТ... ===
  socket.on('typing', (data) => {
    const target = users.find(u => u.name === data.target);
    if (target) {
      if (typingUsers[socket.id]) clearTimeout(typingUsers[socket.id].timeout);
      io.to(target.id).emit('user_typing', { author: data.author, isTyping: true });
      typingUsers[socket.id] = setTimeout(() => {
        io.to(target.id).emit('user_typing', { author: data.author, isTyping: false });
        delete typingUsers[socket.id];
      }, 3000);
    }
  });

  // === НОВЫЙ ПОСТ ===
  socket.on('wall_post', (data) => {
    socket.broadcast.emit('new_wall_post', {
      author: data.author,
      postId: data.postId,
      preview: data.text?.slice(0, 50) || ''
    });
    console.log(`📝 Новый пост от ${data.author}`);
  });

  // === ЛАЙК ===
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

  // === ЗАЯВКА В ДРУЗЬЯ ===
  socket.on('friend_request', (data) => {
    const target = users.find(u => u.name === data.to);
    if (target) {
      io.to(target.id).emit('friend_request_received', {
        from: data.from,
        to: data.to
      });
    }
  });

  socket.on('friend_request_response', (data) => {
    const target = users.find(u => u.name === data.to);
    if (target) {
      io.to(target.id).emit('friend_request_responded', {
        from: data.from,
        to: data.to,
        accepted: data.accepted
      });
    }
  });

  // === ОТКЛЮЧЕНИЕ ===
  socket.on('disconnect', () => {
    users = users.filter(u => u.id !== socket.id);
    io.emit('update_user_list', users);
    console.log(`🔴 Пользователь ${socket.userName || socket.id} отключился`);
    console.log(`📊 В сети: ${users.length} человек`);
  });
});

setInterval(() => {
  if (users.length > 0) {
    console.log(`📊 Онлайн: ${users.map(u => u.name).join(', ')}`);
  }
}, 30000);

console.log(`🚀 Сервер БРО запущен на порту ${process.env.PORT || 3000}`);

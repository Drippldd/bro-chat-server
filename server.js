const io = require('socket.io')(process.env.PORT || 3000, {
  cors: { origin: "*" }
});

let users = []; // Список всех, кто зашел в приложение

io.on('connection', (socket) => {
  console.log('🟢 Новый Бро в сети! ID:', socket.id);

  // === РЕГИСТРАЦИЯ/ВХОД ПОЛЬЗОВАТЕЛЯ ===
  socket.on('register_user', (userData) => {
    socket.userName = userData.name;
    socket.userPhone = userData.phone;
    socket.userId = userData.id;
    
    // Добавляем в список, если его там еще нет
    const existingUser = users.find(u => u.name === userData.name);
    if (!existingUser) {
      users.push({ 
        name: userData.name, 
        phone: userData.phone,
        id: socket.id,
        userId: userData.id
      });
      console.log(`✅ Пользователь ${userData.name} добавлен в сеть`);
    } else {
      // Обновляем ID если пользователь переподключился
      existingUser.id = socket.id;
      console.log(`🔄 Пользователь ${userData.name} переподключился`);
    }
    
    // Рассылаем всем обновленный список людей в сети
    io.emit('update_user_list', users);
  });

  // === ОБНОВЛЕНИЕ ДАННЫХ ПОЛЬЗОВАТЕЛЯ (ник, статус) ===
  socket.on('update_user', (userData) => {
    const user = users.find(u => u.phone === userData.phone);
    if (user) {
      user.name = userData.name;
      socket.userName = userData.name;
      console.log(`✏️ Пользователь сменил ник на: ${userData.name}`);
      io.emit('update_user_list', users);
    }
  });

  // === ПЕРЕСЫЛКА ЛИЧНОГО СООБЩЕНИЯ ===
  socket.on('send_msg', (data) => {
    // Ищем получателя в списке онлайн
    const targetUser = users.find(u => u.name === data.target);
    
    if (targetUser) {
      // Добавляем ID сообщения для отслеживания прочтения
      const msgWithId = {
        ...data,
        msgId: Date.now(),
        timestamp: new Date().toISOString()
      };
      
      // Отправляем получателю
      io.to(targetUser.id).emit('receive_msg', msgWithId);
      
      // Также отправляем отправителю подтверждение, что сообщение доставлено
      socket.emit('msg_delivered', { msgId: msgWithId.msgId, target: data.target });
      
      console.log(`📨 Сообщение от ${data.author} → ${data.target}`);
    } else {
      // Получатель не в сети
      socket.emit('msg_undelivered', { target: data.target });
      console.log(`⚠️ Сообщение от ${data.author} → ${data.target} (оффлайн)`);
    }
  });

  // === ОТМЕТКА О ПРОЧТЕНИИ СООБЩЕНИЙ ===
  socket.on('read_receipt', (data) => {
    // data = { chatId, reader, msgId }
    const readerUser = users.find(u => u.name === data.reader);
    
    if (readerUser) {
      // Отправляем подтверждение прочтения всем участникам чата
      // В реальном приложении нужно найти отправителя сообщения
      socket.broadcast.emit('read_receipt_ack', {
        chatId: data.chatId,
        reader: data.reader,
        msgId: data.msgId
      });
      console.log(`👁️ ${data.reader} прочитал сообщение`);
    }
  });

  // === ПОЛЬЗОВАТЕЛЬ ПЕЧАТАЕТ (typing indicator) ===
  socket.on('typing', (data) => {
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      io.to(targetUser.id).emit('user_typing', {
        author: data.author,
        isTyping: data.isTyping
      });
    }
  });

  // === ОТКЛЮЧЕНИЕ ===
  socket.on('disconnect', () => {
    // Убираем пользователя из списка при выходе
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
  }
}, 30000);

console.log(`🚀 Сервер БРО запущен на порту ${process.env.PORT || 3000}`);

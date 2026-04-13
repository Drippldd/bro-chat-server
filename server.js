const io = require('socket.io')(process.env.PORT || 3000, {
  cors: { origin: "*" }
});

let users = [];

io.on('connection', (socket) => {
  console.log('🟢 Новый Бро в сети! ID:', socket.id);

  // РЕГИСТРАЦИЯ
  socket.on('register_user', (userData) => {
    socket.userName = userData.name;
    socket.userPhone = userData.phone;
    
    const existingIndex = users.findIndex(u => u.phone === userData.phone);
    if (existingIndex !== -1) {
      users[existingIndex].id = socket.id;
      users[existingIndex].name = userData.name;
    } else {
      users.push({
        name: userData.name,
        phone: userData.phone,
        id: socket.id
      });
    }
    
    console.log(`✅ Пользователь ${userData.name} (${userData.phone}) зарегистрирован`);
    io.emit('update_user_list', users);
  });

  // ОТПРАВКА СООБЩЕНИЯ
  socket.on('send_msg', (data) => {
    console.log(`📨 Сообщение от ${data.author} → ${data.target}: ${data.text.substring(0, 30)}`);
    
    const targetUser = users.find(u => u.name === data.target);
    
    if (targetUser) {
      io.to(targetUser.id).emit('receive_msg', data);
      console.log(`✅ Сообщение доставлено ${data.target}`);
    } else {
      console.log(`❌ Получатель ${data.target} не найден в сети`);
      socket.emit('user_offline', { target: data.target });
    }
  });

  // ОБНОВЛЕНИЕ ПРОФИЛЯ
  socket.on('update_user', (data) => {
    const user = users.find(u => u.phone === data.phone);
    if (user) {
      user.name = data.name;
      io.emit('update_user_list', users);
    }
  });

  // ОТКЛЮЧЕНИЕ
  socket.on('disconnect', () => {
    const disconnectedUser = users.find(u => u.id === socket.id);
    if (disconnectedUser) {
      console.log(`🔴 ${disconnectedUser.name} (${disconnectedUser.phone}) отключился`);
    }
    users = users.filter(u => u.id !== socket.id);
    io.emit('update_user_list', users);
    console.log(`📊 В сети: ${users.length}`);
  });
});

const PORT = process.env.PORT || 3000;
io.listen(PORT);
console.log(`🚀 Сервер БРО запущен на порту ${PORT}`);

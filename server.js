const io = require('socket.io')(process.env.PORT || 3000, {
  cors: { origin: "*" }
});

let users = []; // Список всех, кто зашел в приложение

io.on('connection', (socket) => {
  console.log('Новое подключение:', socket.id);

  // Когда пользователь "регистрируется" в приложении
  socket.on('register_user', (userData) => {
    socket.userName = userData.name;
    // Добавляем в список, если его там еще нет
    if (!users.find(u => u.name === userData.name)) {
      users.push({ name: userData.name, id: socket.id });
    }
    // Рассылаем всем обновленный список людей в сети
    io.emit('update_user_list', users);
  });

  // Пересылка личного сообщения
  socket.on('send_msg', (data) => {
    // Ищем ID получателя в нашем списке
    const targetUser = users.find(u => u.name === data.target);
    if (targetUser) {
      io.to(targetUser.id).emit('receive_msg', data);
    }
  });

  socket.on('disconnect', () => {
    // Убираем пользователя из списка при выходе
    users = users.filter(u => u.id !== socket.id);
    io.emit('update_user_list', users);
    console.log('Бро отключился');
  });
});

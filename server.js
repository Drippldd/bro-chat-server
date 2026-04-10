const http = require('http');
const { Server } = require('socket.io');

const server = http.createServer();
const io = new Server(server, {
    cors: { origin: "*" } 
});

// База забаненных (пока в памяти сервера)
const bannedUsers = new Set();
const lastMessageTime = {}; 

io.on('connection', (socket) => {
    console.log(`[INFO]: Новый Бро в сети! ID: ${socket.id}`);

    socket.on('send_msg', (data) => {
        // 1. ПРОВЕРКА НА БАН
        if (bannedUsers.has(data.author)) {
            socket.emit('receive_msg', {
                author: 'СИСТЕМА',
                text: '🚫 Твой аккаунт заблокирован Создателем.',
                type: 'text'
            });
            return;
        }

        // 2. ЗАЩИТА ОТ DDOS/СПАМА (не чаще 1 сек)
        const now = Date.now();
        if (lastMessageTime[socket.id] && (now - lastMessageTime[socket.id] < 1000)) {
            socket.emit('receive_msg', {
                author: 'СИСТЕМА',
                text: '⚠️ Бро, не части! Спам-фильтр активен.',
                type: 'text'
            });
            return;
        }
        lastMessageTime[socket.id] = now;

        // 3. КОМАНДЫ АДМИНА (только если автор - ты)
        // Замени 'ТВОЙ_НИК' на свой ник в чате
        if (data.text.startsWith('/ban ') && data.author === 'ТВОЙ_НИК') {
            const target = data.text.replace('/ban ', '').trim();
            bannedUsers.add(target);
            io.emit('receive_msg', {
                author: 'СИСТЕМА',
                text: `🔨 Пользователь ${target} отправлен в бан!`,
                type: 'text'
            });
            return;
        }

        // 4. ПРОСЛУШКА (видишь всё в логах Render)
        console.log(`[LOG]: ${data.author} пишет: ${data.text}`);

        // Рассылаем всем
        io.emit('receive_msg', data);
    });

    socket.on('disconnect', () => {
        console.log('[INFO]: Бро вышел из чата');
    });
});

// ПОРТ ДЛЯ RENDER (ВАЖНО!)
const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Сервер БРО запущен на порту ${PORT}`);
    console.log(`🛡️ Защита от спама и Админ-панель активны`);
});
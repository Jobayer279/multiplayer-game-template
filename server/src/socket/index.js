const { v4: uuidv4 } = require('uuid');

// In-memory storage for active games and rooms
const rooms = new Map();
const activeGames = new Map();
const userSessions = new Map();

/**
 * Setup Socket.IO event handlers
 * @param {Server} io - Socket.IO server instance
 */
function setupSocketHandlers(io) {
  // Middleware for session handling
  io.use((socket, next) => {
    const sessionId = socket.handshake.auth.sessionId;
    if (sessionId) {
      // Reconnection logic
      const existingSession = userSessions.get(sessionId);
      if (existingSession) {
        socket.sessionId = sessionId;
        socket.userId = existingSession.userId;
        socket.username = existingSession.username;
        console.log(`User reconnected: ${socket.username}, userId: ${socket.userId}`);
        return next();
      }
    }
    
    // New connection
    socket.sessionId = uuidv4();
    socket.userId = uuidv4();
    console.log(`New connection assigned userId: ${socket.userId}`);
    next();
  });

  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);
    
    // Send session details to the client
    socket.emit('session', {
      sessionId: socket.sessionId,
      userId: socket.userId
    });

    // Handle user registration
    socket.on('register', ({ username }, callback) => {
      if (!username || username.trim() === '') {
        return callback({ error: 'Username is required' });
      }
      
      socket.username = username.trim();
      
      // Save session
      userSessions.set(socket.sessionId, {
        userId: socket.userId,
        username: socket.username
      });
      
      console.log(`User registered: ${socket.username}, userId: ${socket.userId}`);
      
      // Send session details back to client
      socket.emit('session', {
        sessionId: socket.sessionId,
        userId: socket.userId
      });
      
      callback({ 
        success: true,
        userId: socket.userId,
        username: socket.username
      });
    });  

    // Handle room creation
    socket.on('createRoom', ({ roomName }, callback) => {
      if (!socket.username) {
        return callback({ error: 'You must register first' });
      }
      
      if (!roomName || roomName.trim() === '') {
        return callback({ error: 'Room name is required' });
      }
      
      const roomId = uuidv4();
      const newRoom = {
        id: roomId,
        name: roomName.trim(),
        createdBy: socket.username,
        creatorId: socket.userId,
        players: [],
        maxPlayers: 2,
        status: 'waiting', // waiting, playing, finished
        createdAt: new Date().toISOString()
      };
      
      rooms.set(roomId, newRoom);
      
      callback({ success: true, roomId });

      console.log('Room created:', newRoom);
      console.log('Rooms list:', Array.from(rooms.values()));
      
      // Broadcast updated rooms list
      io.emit('roomsList', Array.from(rooms.values()));
    });

    // Handle getting rooms list
    socket.on('getRooms', (callback) => {
      callback(Array.from(rooms.values()));
    });

    // Handle joining a room
    socket.on('joinRoom', ({ roomId }, callback) => {
      if (!socket.username) {
        return callback({ error: 'You must register first' });
      }
      
      console.log('Joining room:', roomId);
      const room = rooms.get(roomId);
      console.log('Room found:', room);
      
      if (!room) {
        return callback({ error: 'Room not found' });
      }
      
      // Check if player is already in the room
      const playerIndex = room.players.findIndex(player => player.userId === socket.userId);
      const playerExists = playerIndex !== -1;
      
      // If player is already in the room, just update their socket ID and return success
      if (playerExists) {
        // Update socket ID in case it changed (reconnection)
        room.players[playerIndex].socketId = socket.id;
        socket.join(roomId);
        
        // Get the current game if it exists
        const game = activeGames.get(roomId);
        
        // Make sure player has the correct game state
        if (game) {
          console.log(`Player ${socket.username} reconnected to game:`, {
            roomId,
            currentTurn: game.currentTurn,
            playerIds: game.players.map(p => p.userId)
          });
        }
        
        callback({ 
          success: true, 
          room,
          game: game || null
        });
        
        return;
      }
      
      // For new players, check room status and capacity
      if (room.players.length >= room.maxPlayers) {
        return callback({ error: 'Room is full' });
      }
      
      if (room.status !== 'waiting') {
        return callback({ error: 'Game already started' });
      }
      
      // Add new player to the room
      const player = {
        userId: socket.userId,
        username: socket.username,
        socketId: socket.id
      };
      
      room.players.push(player);
      socket.join(roomId);
      
      callback({ success: true, room });
      
      // Notify room members
      io.to(roomId).emit('playerJoined', {
        userId: socket.userId,
        username: socket.username,
        room
      });
      
      // Start game if room is full
      if (room.players.length === room.maxPlayers) {
        // Small delay to ensure both clients have processed the playerJoined event
        setTimeout(() => {
          startGame(io, roomId);
        }, 500);
      }
      
      // Update rooms list for everyone
      io.emit('roomsList', Array.from(rooms.values()));
    });

    // Handle leaving a room
    socket.on('leaveRoom', ({ roomId }, callback) => {
      leaveRoom(io, socket, roomId);
      if (callback) callback({ success: true });
    });

    // Handle game moves
    socket.on('gameMove', ({ roomId, move }) => {
      const game = activeGames.get(roomId);
      
      if (!game) return;
      
      // Validate if it's the player's turn
      if (game.currentTurn !== socket.userId) {
        return socket.emit('gameError', { message: 'Not your turn' });
      }
      
      // Process the move
      const result = processGameMove(game, move, socket.userId);
      
      if (result.error) {
        return socket.emit('gameError', { message: result.error });
      }
      
      // Broadcast updated game state
      io.to(roomId).emit('gameUpdate', game);
      
      // Check for game over
      if (game.status === 'finished') {
        io.to(roomId).emit('gameOver', {
          winner: game.winner,
          winningLine: game.winningLine
        });
        
        // Update room status
        const room = rooms.get(roomId);
        if (room) {
          room.status = 'finished';
          io.emit('roomsList', Array.from(rooms.values()));
        }
      }
    });

    // Handle chat messages
    socket.on('sendMessage', ({ roomId, message }) => {
      if (!socket.username || !message || message.trim() === '') return;
      
      const room = rooms.get(roomId);
      if (!room) return;
      
      const chatMessage = {
        id: uuidv4(),
        userId: socket.userId,
        username: socket.username,
        message: message.trim(),
        timestamp: new Date().toISOString()
      };
      
      io.to(roomId).emit('newMessage', chatMessage);
    });

    // Handle game restart request
    socket.on('restartGame', ({ roomId }, callback) => {
      const room = rooms.get(roomId);
      
      if (!room) {
        return callback({ error: 'Room not found' });
      }
      
      if (room.creatorId !== socket.userId) {
        return callback({ error: 'Only the room creator can restart the game' });
      }
      
      if (room.status !== 'finished') {
        return callback({ error: 'Game is not finished yet' });
      }
      
      // Reset room and start new game
      room.status = 'waiting';
      
      // Start new game if room is full
      if (room.players.length === room.maxPlayers) {
        startGame(io, roomId);
        callback({ success: true });
      } else {
        callback({ success: true, waitingForPlayers: true });
      }
      
      // Update rooms list
      io.emit('roomsList', Array.from(rooms.values()));
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      console.log(`User disconnected: ${socket.id}`);
      
      // Update user session
      if (socket.sessionId) {
        const session = userSessions.get(socket.sessionId);
        if (session) {
          session.connected = false;
          // Keep session data for reconnection
          setTimeout(() => {
            // Clean up session if no reconnection after 1 hour
            if (!session.connected) {
              userSessions.delete(socket.sessionId);
            }
          }, 60 * 60 * 1000);
        }
      }
      
      // Handle leaving all rooms
      for (const [roomId, room] of rooms.entries()) {
        if (room.players.some(player => player.socketId === socket.id)) {
          leaveRoom(io, socket, roomId);
        }
      }
    });
  });
}

/**
 * Start a new game in a room
 * @param {Server} io - Socket.IO server instance
 * @param {string} roomId - Room ID
 */
function startGame(io, roomId) {
  const room = rooms.get(roomId);
  
  if (!room || room.players.length < 2) return;
  
  room.status = 'playing';
  
  // Make sure players array is properly formed with exactly 2 players
  const validPlayers = room.players.slice(0, 2);
  if (validPlayers.length !== 2) {
    console.error('Cannot start game: need exactly 2 players');
    return;
  }
  
  // Initialize tic-tac-toe game state
  const game = {
    roomId,
    board: Array(9).fill(null),
    players: validPlayers.map((player, index) => ({
      ...player,
      symbol: index === 0 ? 'X' : 'O'
    })),
    currentTurn: validPlayers[0].userId, // First player starts
    status: 'playing',
    winner: null,
    winningLine: null,
    startedAt: new Date().toISOString()
  };
  
  console.log('Starting game:', {
    roomId,
    players: game.players.map(p => ({ userId: p.userId, username: p.username, symbol: p.symbol })),
    currentTurn: game.currentTurn
  });
  
  activeGames.set(roomId, game);
  
  // Notify players that game has started
  io.to(roomId).emit('gameStarted', game);
}

/**
 * Process a game move
 * @param {Object} game - Game state
 * @param {Object} move - Move details
 * @param {string} userId - User ID making the move
 * @returns {Object} Result of the move
 */
function processGameMove(game, move, userId) {
  if (game.status !== 'playing') {
    return { error: 'Game is not active' };
  }
  
  const { position } = move;
  
  if (position < 0 || position > 8 || game.board[position] !== null) {
    return { error: 'Invalid move' };
  }
  
  // Find player symbol
  const player = game.players.find(p => p.userId === userId);
  if (!player) {
    return { error: 'Player not found' };
  }
  
  // Update board
  game.board[position] = player.symbol;
  
  // Check for win
  const winResult = checkWin(game.board);
  if (winResult.winner) {
    game.status = 'finished';
    game.winner = player.userId;
    game.winningLine = winResult.line;
  } 
  // Check for draw
  else if (!game.board.includes(null)) {
    game.status = 'finished';
    game.winner = 'draw';
  } 
  // Switch turns
  else {
    // Find the other player
    const nextPlayer = game.players.find(p => p.userId !== userId);
    game.currentTurn = nextPlayer.userId;
  }
  
  return { success: true };
}

/**
 * Check if there's a winner
 * @param {Array} board - Game board
 * @returns {Object} Result with winner and winning line
 */
function checkWin(board) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // Rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // Columns
    [0, 4, 8], [2, 4, 6]             // Diagonals
  ];
  
  for (const line of lines) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  
  return { winner: null, line: null };
}

/**
 * Handle a player leaving a room
 * @param {Server} io - Socket.IO server instance
 * @param {Socket} socket - Socket instance
 * @param {string} roomId - Room ID
 */
function leaveRoom(io, socket, roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  
  // Remove player from room
  room.players = room.players.filter(player => player.socketId !== socket.id);
  
  // Notify others in the room
  socket.to(roomId).emit('playerLeft', {
    userId: socket.userId,
    username: socket.username
  });
  
  // Leave the socket room
  socket.leave(roomId);
  
  // Handle empty room
  if (room.players.length === 0) {
    rooms.delete(roomId);
    activeGames.delete(roomId);
  } 
  // Handle game interruption
  else if (room.status === 'playing') {
    const game = activeGames.get(roomId);
    if (game) {
      game.status = 'interrupted';
      io.to(roomId).emit('gameInterrupted', {
        message: `${socket.username} left the game`
      });
      
      // Update room status
      room.status = 'waiting';
    }
  }
  
  // Update rooms list for everyone
  io.emit('roomsList', Array.from(rooms.values()));
}

module.exports = setupSocketHandlers;

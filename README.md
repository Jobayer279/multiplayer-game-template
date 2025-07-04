# Multiplayer Game Template for Railway

A production-ready multiplayer game template that enables developers to quickly deploy and customize real-time multiplayer games using ReactJS, Node.js, and Socket.IO.

## Features

### MVP (Current Version)
- **Game Server**: Node.js backend with Socket.IO for real-time communication
- **Game Client**: React-based frontend with responsive design
- **Room System**: Support for multiple concurrent game rooms
- **Basic Authentication**: Username-based login with session persistence
- **Game Lobby**: Room listing, creation, and joining functionality
- **In-Game Chat**: Text chat functionality within game rooms
- **Reconnection Logic**: Ability to rejoin ongoing games after disconnection
- **Turn-Based Gameplay**: Simple card/board game mechanics (Tic-tac-toe)

### Future Phases
- Enhanced authentication with user accounts
- Matchmaking system
- Game history and statistics
- Advanced game mechanics options
- Spectator mode
- Tournament functionality
- AI opponents
- Custom game creation with rule modifications

## Quick Start

### Deploy on Railway
[![Deploy on Railway](https://railway.app/button.svg)](https://railway.app/template/multiplayer-game)

### Local Development
1. Clone the repository
2. Install dependencies:
   ```
   # Install server dependencies
   cd server
   npm install

   # Install client dependencies
   cd ../client
   npm install
   ```
3. Set up environment variables (copy `.env.example` to `.env` in both client and server directories)
4. Start the development servers:
   ```
   # Start server
   cd server
   npm run dev

   # Start client in another terminal
   cd client
   npm start
   ```

## Project Structure

```
multiplayer-game-template/
├── client/                 # React frontend
│   ├── public/             # Static assets
│   └── src/                # Source code
│       ├── components/     # UI components
│       ├── contexts/       # State management
│       ├── hooks/          # Custom hooks
│       ├── services/       # API and socket services
│       └── utils/          # Helper functions
└── server/                 # Node.js backend
    └── src/
        ├── config/         # Configuration
        ├── controllers/    # Route controllers
        ├── game/           # Game logic
        ├── middleware/     # Express middleware
        ├── models/         # Data models
        └── socket/         # Socket.IO handlers
```

## Customization

This template provides a foundation for building multiplayer games. To customize:

1. **Game Logic**: Modify the game logic in `server/src/game/` to implement your own game rules
2. **UI Components**: Customize the UI components in `client/src/components/` to match your game design
3. **Game Assets**: Add your own game assets in `client/public/`

## Technologies

- **Frontend**: React, Socket.IO Client, CSS Modules
- **Backend**: Node.js, Express, Socket.IO
- **Deployment**: Railway

## License

MIT

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

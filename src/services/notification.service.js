const { Notification } = require('../models');

let ioRef = null;

const setSocketIO = (io) => {
  ioRef = io;
};

const getSocketIO = () => ioRef;

const emitToRoom = (room, event, payload) => {
  if (ioRef && room) {
    ioRef.to(room).emit(event, payload);
  }
};

const notifyUser = async ({ userId, title, body, type = 'system', data = {} }) => {
  if (!userId) return null;
  const notification = await Notification.create({
    user: userId,
    title,
    body,
    type,
    data,
  });

  emitToRoom(`user:${userId.toString()}`, 'notification:new', {
    notification,
  });

  return notification;
};

module.exports = {
  setSocketIO,
  getSocketIO,
  emitToRoom,
  notifyUser,
};

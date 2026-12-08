const ApiResponse = require('../utils/ApiResponse');
const asyncHandler = require('../utils/asyncHandler');
const { getPagination, buildPaginationMeta } = require('../utils/pagination');
const { Notification, User } = require('../models');

const listMyNotifications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = { user: req.user._id };
  if (req.query.unreadOnly === 'true') {
    filter.isRead = false;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
    Notification.countDocuments({ user: req.user._id, isRead: false }),
  ]);

  return ApiResponse.success(res, {
    message: 'Notifications fetched.',
    data: {
      unreadCount,
      notifications,
    },
    meta: buildPaginationMeta({ total, page, limit }),
  });
});

const markAsRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { isRead: true, readAt: new Date() },
    { new: true }
  );

  return ApiResponse.success(res, {
    message: 'Notification marked as read.',
    data: notification,
  });
});

const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { user: req.user._id, isRead: false },
    { isRead: true, readAt: new Date() }
  );

  return ApiResponse.success(res, {
    message: 'All notifications marked as read.',
  });
});

const registerDeviceToken = asyncHandler(async (req, res) => {
  const { fcmToken } = req.body;
  if (fcmToken) {
    await User.findByIdAndUpdate(req.user._id, {
      $addToSet: { fcmTokens: fcmToken },
    });
  }
  return ApiResponse.success(res, {
    message: 'Device notification token registered.',
  });
});

module.exports = {
  listMyNotifications,
  markAsRead,
  markAllAsRead,
  registerDeviceToken,
};

import express from "express";
import {
	registerDevice,
	unregisterDevice,
	createNotification,
	getCurrentUserNotifications,
	getAllUserNotifications,
	markAllNotificationsAsRead,
	removeNotification,
	notificationWebhook,
} from "./notifications.controller";
import { authMiddleware } from "../../middlewares/auth.middleware";

const router = express.Router();

router.post("/hooks", notificationWebhook);

// Create a notification
router.post("/create", authMiddleware(), createNotification);

// Get current user's unread notifications (header bell)
router.get("/alert", authMiddleware(), getCurrentUserNotifications);

// Full notification history for account centre
router.get("/all", authMiddleware(), getAllUserNotifications);


// Mark all notifications as read
router.patch("/read-all", authMiddleware(), markAllNotificationsAsRead); 

// Remove a specific notification
// Native push devices for iOS (APNs) and Android (FCM). Declared before /:notificationId.
router.post("/devices", authMiddleware(), registerDevice);
router.delete("/devices/:token", authMiddleware(), unregisterDevice);

router.delete("/:notificationId", authMiddleware(), removeNotification);


export default router;

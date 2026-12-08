const db = require('../config/db');

/**
 * Creates a notification for a specific user if a duplicate unread one doesn't exist
 */
async function createNotification({ userId, type, title, message, relatedRecordId = null }) {
    try {
        // Prevent exact duplicate unread notifications
        const [existing] = await db.query(
            `SELECT notification_id FROM notifications
             WHERE user_id = ? AND type = ? AND related_record_id <=> ? AND is_read = FALSE
             LIMIT 1`,
            [userId, type, relatedRecordId]
        );

        if (existing.length > 0) {
            return existing[0].notification_id;
        }

        const [result] = await db.query(
            `INSERT INTO notifications (user_id, type, title, message, related_record_id, is_read)
             VALUES (?, ?, ?, ?, ?, FALSE)`,
            [userId, type, title, message, relatedRecordId]
        );

        return result.insertId;
    } catch (err) {
        console.error('Error creating notification:', err.message);
        return null;
    }
}

module.exports = {
    createNotification
};


import { Router } from 'express';
import { db } from '../config/firebase.js';

const router = Router();

const LIMIT = 50;

router.get('/', async (req, res, next) => {
  try {
    const cursor = String(req.query.cursor || '').trim();

    let query = db
      .collection('stock_audit')
      .orderBy('createdAtMs', 'desc')
      .limit(LIMIT);

    if (cursor) {
      if (cursor.length > 150) {
        return res.status(400).json({
          error: 'Cursor সঠিক নয়।',
        });
      }

      const cursorSnap = await db
        .collection('stock_audit')
        .doc(cursor)
        .get();

      if (!cursorSnap.exists) {
        return res.status(400).json({
          error: 'Audit cursor পাওয়া যায়নি।',
        });
      }

      query = query.startAfter(cursorSnap);
    }

    const snapshot = await query.get();

    const entries = snapshot.docs.map((doc) => ({
      id: doc.id,
      ...doc.data(),
    }));

    return res.json({
      success: true,
      entries,
      nextCursor:
        entries.length === LIMIT
          ? entries[entries.length - 1].id
          : null,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

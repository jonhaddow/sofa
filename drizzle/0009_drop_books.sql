DELETE FROM `list_item` WHERE `list_id` IN (SELECT `id` FROM `media_list` WHERE `kind` = 'book');
--> statement-breakpoint
DELETE FROM `media_list` WHERE `kind` = 'book';

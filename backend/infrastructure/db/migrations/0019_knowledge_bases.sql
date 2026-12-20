CREATE TABLE `knowledge_bases` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`embeddingModel` text NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `knowledge_chunks` (
	`documentId` integer NOT NULL,
	`chunkIndex` integer NOT NULL,
	`startChar` integer NOT NULL,
	`text` text NOT NULL,
	`vector` text NOT NULL,
	PRIMARY KEY(`documentId`, `chunkIndex`),
	FOREIGN KEY (`documentId`) REFERENCES `knowledge_documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `knowledge_documents` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sourceId` integer NOT NULL,
	`originalName` text NOT NULL,
	`mimeType` text NOT NULL,
	`sizeBytes` integer NOT NULL,
	`storagePath` text NOT NULL,
	`extractedTextPath` text,
	`sha256` text NOT NULL,
	`scan` text,
	`totalChunks` integer,
	`error` text,
	`createdAt` integer NOT NULL,
	`indexedAt` integer,
	FOREIGN KEY (`sourceId`) REFERENCES `knowledge_sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `knowledge_documents_source_id_idx` ON `knowledge_documents` (`sourceId`);--> statement-breakpoint
CREATE TABLE `knowledge_sources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kbId` integer NOT NULL,
	`name` text NOT NULL,
	`priority` integer NOT NULL,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`kbId`) REFERENCES `knowledge_bases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `knowledge_sources_kb_id_idx` ON `knowledge_sources` (`kbId`);
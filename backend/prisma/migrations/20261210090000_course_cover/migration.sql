-- Muqova endi tashqi havola emas, serverdagi fayl nomi (hash.jpg|png|webp)
ALTER TABLE "courses" RENAME COLUMN "coverUrl" TO "coverFile";

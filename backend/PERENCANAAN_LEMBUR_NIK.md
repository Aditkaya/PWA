# NIK perencanaan lembur

Sebelum endpoint perencanaan lembur yang baru digunakan, jalankan dari root proyek:

```sh
php backend/add_nik_perencanaan_lemburs.php
```

Migrasi menambahkan kolom `nik` bertipe teks pada `perencanaan_lemburs` dan mengisi
NIK yang kosong menggunakan relasi `karyawan_id` ke `karyawans.id`. Migrasi dapat
dijalankan ulang tanpa menimpa NIK yang telah tersimpan. Data lama dengan karyawan
yang sudah dihapus atau belum memiliki NIK dilaporkan sebagai belum lengkap.

Pembuatan rencana mengambil NIK dari master karyawan, bukan dari input browser.
Jika salah satu karyawan tidak ditemukan atau NIK kosong, seluruh pembuatan dalam
permintaan tersebut dibatalkan. NIK disimpan sebagai teks agar nol di depan tetap
utuh. Perubahan tanggal atau jam tidak mengubah salinan NIK yang sudah disimpan.

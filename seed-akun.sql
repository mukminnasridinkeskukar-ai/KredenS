-- ============================================================
-- KREDENS — Isi 11 akun bawaan ke Neon (password semua akun: kredens123)
-- Termasuk akun superadmin (pengelola template kewenangan klinis).
-- Cara pakai: SQL Editor Neon -> tempel seluruh isi -> Run.
-- Aman diulang (tidak menduplikasi akun).
-- CATATAN: jalankan init-neon.sql (DB baru) atau update-neon-v110.sql
-- (DB lama) TERLEBIH DAHULU.
-- ============================================================

INSERT INTO "User" ("id", "email", "passwordHash", "nama", "role", "nip", "jabatan", "instansi", "isActive", "statusAkun")
VALUES
  ('usr_e9d2aa32de1ab8db0f4b', 'asesi@kredens.go.id', 'scrypt:a3f37c89624e5883e4bba180f5905657:69e117a550fd4c1ef35b3eacba2e748075370db40cbea2b069a1e233bb89ed442ec809f72e9fcc5e5ea834d1afc38331177603a063782f5d577969d38ef08c33', 'Ns. Ratna Kurniawati, S.Kep', 'ASESI', '198705122010012004', 'Perawat Ahli Pertama', 'Puskesmas Tenggarong', true, 'AKTIF'),
  ('usr_a263dfffb73c62d63592', 'asesor@kredens.go.id', 'scrypt:6c187f218b69e6917dd617d88e89c206:0f6a146ca621e32977ba57865faa827306d76ee816473b910d46191752f6530f35ff5dd7c95dfd3f736cae7f1c37c191ebe2d1c3eb5229b94776c3112b141112', 'drg. Siti Aminah, M.Kes', 'ASESOR', '198003152005012003', 'Asesor Kredensial', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_2469302c6f13f4323838', 'asesor2@kredens.go.id', 'scrypt:68a2029952c36ff2ec82d5483570d422:466389cbfeb7b2efa5df6a532e71181271dc5a0d757af2ab295d05e7b8034899943c7799c33f8d55378724ee97b454f359b2d6e6bdca69b46cfa9d314ddc0892', 'dr. Rahmat Hidayat, Sp.OG', 'ASESOR', '198506172009011004', 'Asesor Kredensial', 'RSUD Tenggarong', true, 'AKTIF'),
  ('usr_649d37d7c9090b247a00', 'asesor3@kredens.go.id', 'scrypt:71dc704ae2dfd36af38d1dec4b1edc5b:0c7824cf2e37fb72f6f7a5a229a88facf9c88e78172ee5c60defb1c74e144f21d54a94de65d202350c4d3761d7b001293f7c3863439621bf838653a4c5af0e6b', 'Ns. Suryanto, S.Kep, M.Kes', 'ASESOR', '198811032012011005', 'Asesor Kredensial', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_6a35c55e3adc32bf634d', 'asesor4@kredens.go.id', 'scrypt:a8c32e9c8c6eab0de9a079bde8230db2:2611f5c2f7111de49c3938950b0cf5d5380bd638a1fdab4aa7e9ef19bca950380c6bda83c29c89a96d12d094f550ef3066fd10b8adca91d0887e0d51517c1045', 'Apt. Dewi Lestari, M.Farm', 'ASESOR', '199007222014022006', 'Asesor Kredensial', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_011cafb35b717bfafac2', 'operator@kredens.go.id', 'scrypt:92c9feebd9f69c9def5ba0179255d2b6:dd2ee4f88ced5aff59341e9efd4bebfc2df547234329d0e8098e1f8b8d3c7d491ae1e610cbc1551d3f48fe52e43ea21caa496bb52de1f3b52f1e3dc12936e058', 'Yudho Prasetyo, S.Kom', 'OPERATOR_KREDENSIAL', '199102232015031001', 'Operator Kredensial', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_572d066611ee5a51fe03', 'ketuatim@kredens.go.id', 'scrypt:65b9dd5d2dd35bc4dc64d1f667ce2294:e7ac84d1d2d7f34811b3b03b583e0cac3e3e95e4a27a8fa0062cef8607b9f3e068eba66a6d4686de03a0b742657bdffc8497ceef0f97f6108ce8ef8e6a3df8c0', 'dr. H. Muhajir, Sp.PD', 'KETUA_TIM_KREDENSIAL', '197504102003121002', 'Ketua Tim Kredensial', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_40a8819701bbb63a415a', 'mitra@kredens.go.id', 'scrypt:45adf07be0fb0925535f6f754158b49e:00079d192bcd3f08bef1af6c5d9b4770d7a51622e414fa5198ef6fd62548be927808dd358520975b43678ae5f14396e943638bce660bbca5d86c9a9099bc308a', 'dr. Amelia Putri', 'MITRA_BESTARI', '199204182018012005', 'Mitra Bestari', 'RSUD Tenggarong', true, 'AKTIF'),
  ('usr_eec75a158786aaad802f', 'pimpinan@kredens.go.id', 'scrypt:c9ec51ca940801d5d481ddd3991459aa:f37b6a46eaf5f36b29a985830c407591c7e4ca6b8147c4209d6d6e915903c55c1630083e2983df26aeb13bef582b55b2baea00edadb05134dac6b5ea536ca5f5', 'dr. Hasan Basri', 'PIMPINAN_FASYANKES', '197809202006041003', 'Kepala Puskesmas', 'Puskesmas Tenggarong', true, 'AKTIF'),
  ('usr_d4f548b5b56ecbd34934', 'kadis@kredens.go.id', 'scrypt:35737e90f0f99bfe5a59c8074bab9e2b:6a6b5572675cac658b96712525acf628a4393c71e1870757da74dace32cfa0c94916018c4006c715a8ace822fc66315ff247ef68f8797dd519784f2263e43dca', 'H. Dr. Hamdani, M.Kes', 'KEPALA_DINAS_KESEHATAN', '197002051995121001', 'Kepala Dinas Kesehatan', 'Dinas Kesehatan Kukar', true, 'AKTIF'),
  ('usr_8b8030d57796755f9763', 'superadmin@kredens.go.id', 'scrypt:a0a24f7f6bac10055c230c3bc335da9b:f552dc569f094d22fc09cafd5598965f6c4d4120611afc1f3fb31146526e1e2ea281c38f0fc8fa22bec6bc0b87502821274424b731e7114de26a1f6624cbd218', 'Superadmin KREDENS', 'SUPERADMIN', '198812312010011001', 'Superadmin', 'Dinas Kesehatan Kukar', true, 'AKTIF')
ON CONFLICT ("email") DO NOTHING;

# Skenario penerimaan UC-02 dari SRS Lampiran F, Tabel B.3, dijalankan lewat browser (`npm run test:bdd:ui`).
# Langkah memakai kosakata Behat/Mink: panel suara tidak bisa didengar browser uji, jadi ucapan penelepon diketik di kolom
# "Ketik pertanyaan untuk CS AI" lalu dikirim, dan kalimat agen diperiksa di elemen TranskripPercakapan. Nomor tiket contoh
# ADU-0456 dicocokkan dengan nomor tiket yang benar-benar terbit.
@ui @uc-02
Feature: Voice Complaint Submission

  Scenario: Complete complaint receives a ticket number (Basic Path)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "2"
    Then I should see "Silakan sebutkan nama produk, kronologi kejadian, nama, dan nomor telepon Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Krim Wajah Glowing membuat kulit saya iritasi setelah dua hari pemakaian. Nama saya Budi Santoso, nomor telepon 081234567890."
    And I press "Kirim"
    Then I should see "Krim Wajah Glowing" in the "TranskripPercakapan" element
    And I should see "Nomor telepon Anda nol delapan satu dua, tiga empat lima enam, tujuh delapan sembilan nol. Apakah sudah benar?" in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Ya"
    And I press "Kirim"
    Then I should see "Pengaduan Anda telah dicatat dengan nomor tiket ADU-0456. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya." in the "TranskripPercakapan" element

  Scenario: Missing complaint data is asked again (Alternative Path 1)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "2"
    Then I should see "Silakan sebutkan nama produk, kronologi kejadian, nama, dan nomor telepon Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Krim Wajah Glowing membuat kulit saya iritasi. Nama saya Budi Santoso."
    And I press "Kirim"
    Then I should see "Krim Wajah Glowing" in the "TranskripPercakapan" element
    And I should see "Mohon sebutkan nomor telepon Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "081234567890"
    And I press "Kirim"
    Then I should see "Nomor telepon Anda nol delapan satu dua, tiga empat lima enam, tujuh delapan sembilan nol. Apakah sudah benar?" in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Ya"
    And I press "Kirim"
    Then I should see "Pengaduan Anda telah dicatat dengan nomor tiket ADU-0456. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk tindak lanjutnya." in the "TranskripPercakapan" element

  Scenario: Call ends before the complaint data is complete (Exception Path 1)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "2"
    Then I should see "Silakan sebutkan nama produk, kronologi kejadian, nama, dan nomor telepon Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Krim Wajah Glowing membuat kulit saya iritasi."
    And I press "Kirim"
    Then I should see "Krim Wajah Glowing" in the "TranskripPercakapan" element
    When I press "Akhiri Panggilan"
    Then I should see "Panggilan berakhir. Pengaduan belum lengkap sehingga nomor tiket tidak diterbitkan."

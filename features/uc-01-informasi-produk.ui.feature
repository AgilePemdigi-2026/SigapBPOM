# Skenario penerimaan UC-01 dari SRS Lampiran F, Tabel B.2, dijalankan lewat browser (`npm run test:bdd:ui`).
# Langkah memakai kosakata Behat/Mink: panel suara tidak bisa didengar browser uji, jadi ucapan penelepon diketik di kolom
# "Ketik pertanyaan untuk CS AI" lalu dikirim, dan kalimat agen diperiksa di elemen TranskripPercakapan. Nomor tiket contoh
# ESK-0123 dicocokkan dengan nomor tiket yang benar-benar terbit.
# Background menuliskan prasyarat yang di SRS tersirat. Data registrasi cekbpom dan jawaban AI dilayani server tiruan
# (features/support/tiruan.mjs). Materi rujukan sama dengan yang disimpan UC-07 Basic Path; jawaban AI tiruan tanpa kalimat
# Sumber, jadi Alternative Path 1 membuktikan gateway menyusun sumbernya dari basis pengetahuan (REQ-1.6, NFR-8).
# Cakupan: REQ-1.1, REQ-1.2, REQ-1.3, NFR-7 (Basic Path, Alternative Path 3), REQ-1.7, NFR-6 (Alternative Path 2),
# REQ-1.5, BR-7 (Alternative Path 4), REQ-1.8 (Exception Path 1), REQ-1.4, BR-6 (Exception Path 2), NFR-19.
@ui @uc-01
Feature: Voice Information Service

  Background:
    Given the BPOM registration data contains:
      | nama               | merek | nomor                   | status  | pendaftar                  |
      | Susu Formula Sehat | Sehat | BPOM RI MD 865009001234 | Berlaku | PT Nutrisi Sehat Indonesia |
      | Susu Formula Prima | Prima | BPOM RI MD 865009001235 | Berlaku | PT Nutrisi Prima Indonesia |
      | Susu Formula Bunda | Bunda | BPOM RI MD 865009001236 | Berlaku | PT Nutrisi Bunda Indonesia |
      | Susu Formula Ceria | Ceria | BPOM RI MD 865009001237 | Berlaku | PT Nutrisi Ceria Indonesia |
      | Susu Formula Juara | Juara | BPOM RI MD 865009001238 | Berlaku | PT Nutrisi Juara Indonesia |
    And the material "Ketentuan Izin Edar Suplemen Kesehatan" with reference "Peraturan BPOM Nomor 17 Tahun 2019" is ready to use
    And the AI agent answers:
      | pertanyaan                               | jawaban                                                             |
      | Apa syarat izin edar suplemen kesehatan? | Suplemen kesehatan wajib memiliki izin edar BPOM sebelum diedarkan. |
      | Berapa harga tiket kereta ke Jakarta?    | Pertanyaan tersebut berada di luar cakupan layanan HaloBPOM.        |

  Scenario: Product is registered and the licence is valid (Basic Path)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Susu Formula Sehat"
    And I press "Kirim"
    Then I should see "Susu Formula Sehat" in the "TranskripPercakapan" element
    And I should see "Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku." in the "TranskripPercakapan" element

  Scenario: Education question is answered with its reference (Alternative Path 1)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Apa syarat izin edar suplemen kesehatan?"
    And I press "Kirim"
    Then I should see "Apa syarat izin edar suplemen kesehatan?" in the "TranskripPercakapan" element
    And I should see "Suplemen kesehatan wajib memiliki izin edar BPOM sebelum diedarkan." in the "TranskripPercakapan" element
    And I should see "Peraturan BPOM Nomor 17 Tahun 2019" in the "TranskripPercakapan" element

  Scenario: Question is forwarded to an officer (Alternative Path 2)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Apakah obat batuk ini aman untuk ibu hamil?"
    And I press "Kirim"
    Then I should see "Apakah obat batuk ini aman untuk ibu hamil?" in the "TranskripPercakapan" element
    And I should see "Pertanyaan Anda akan diteruskan kepada petugas. Mohon sebutkan nomor telepon Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "081234567890"
    And I press "Kirim"
    Then I should see "Nomor telepon Anda nol delapan satu dua, tiga empat lima enam, tujuh delapan sembilan nol. Apakah sudah benar?" in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Ya"
    And I press "Kirim"
    Then I should see "Nomor tiket Anda ESK-0123. Petugas akan menghubungi Anda melalui WhatsApp atau telepon untuk menyampaikan jawabannya." in the "TranskripPercakapan" element

  Scenario: Product is not found in the registration data (Alternative Path 3)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Krim Pemutih Instan"
    And I press "Kirim"
    Then I should see "Krim Pemutih Instan" in the "TranskripPercakapan" element
    And I should see "Produk tidak ditemukan pada data registrasi BPOM. Tekan 2 untuk menyampaikan pengaduan." in the "TranskripPercakapan" element

  Scenario: Product name matches more than one registration (Alternative Path 4)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Susu Formula"
    And I press "Kirim"
    Then I should see "Susu Formula" in the "TranskripPercakapan" element
    And I should see "Ditemukan 5 produk. Pilih salah satu: Susu Formula Sehat, Susu Formula Prima, atau Susu Formula Bunda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Susu Formula Sehat"
    And I press "Kirim"
    Then I should see "Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku." in the "TranskripPercakapan" element

  Scenario: Question is outside the drug and food topic (Exception Path 1)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Berapa harga tiket kereta ke Jakarta?"
    And I press "Kirim"
    Then I should see "Berapa harga tiket kereta ke Jakarta?" in the "TranskripPercakapan" element
    And I should see "Pertanyaan tersebut berada di luar cakupan layanan HaloBPOM." in the "TranskripPercakapan" element

  Scenario: Product name is not clearly heard (Exception Path 2)
    Given I am on the "/homepage" page
    When I press "Telepon CS AI"
    Then I should see the "PanelPercakapanSuara" element
    And I should see "Tekan 1 untuk informasi produk, tekan 2 untuk pengaduan." in the "TranskripPercakapan" element
    When I press "1"
    Then I should see "Silakan sebutkan nama produk atau pertanyaan Anda." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Su... Formu... Seh..."
    And I press "Kirim"
    Then I should see "Maaf, nama produk kurang jelas. Mohon sebutkan kembali." in the "TranskripPercakapan" element
    When I fill in "Ketik pertanyaan untuk CS AI" with "Susu Formula Sehat"
    And I press "Kirim"
    Then I should see "Susu Formula Sehat terdaftar dengan nomor izin edar BPOM RI MD 865009001234, status izin Berlaku." in the "TranskripPercakapan" element

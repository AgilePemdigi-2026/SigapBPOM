# Skenario penerimaan REQ-4.5 (T-F5.5-06): petugas berhak memilih provider AI di Pantau AI Agent, dijalankan lewat browser
# (`npm run test:bdd:ui`). Kondisi perangkat AI lokal diatur di Ollama tiruan (port 8091) yang diperiksa Voice Gateway
# (OLLAMA_URL), atau di /voice/kesehatan tiruan dalam mode tiruan (features/README.md). Skenario tanpa hak butuh Supabase lokal.
@ui @uc-04 @REQ-4.5
Feature: AI Provider Selection (REQ-4.5)

  Background:
    Given I am logged in as a HaloBPOM officer
    And the AI provider is "Cloud (GPT)"
    And the local AI device is running

  Scenario: Authorized officer switches to the local AI (REQ-4.5 Basic Path)
    Given I am on the "/pantau-ai-agent" page
    When I select "Lokal (Ollama)" from "Provider AI"
    And I press "Simpan"
    Then I should see "Provider AI berhasil diubah."
    When I go to "/pantau-ai-agent"
    Then the "Lokal (Ollama)" checkbox should be checked

  Scenario: Officer without the right sees the options disabled (REQ-4.5 Alternative Path 1)
    Given I am on the "/pantau-ai-agent" page
    And I do not have the right to change the AI provider
    When I select "Lokal (Ollama)" from "Provider AI"
    Then the "Lokal (Ollama)" checkbox should not be checked
    And I should see "Anda tidak memiliki hak mengubah provider AI."

  Scenario: Choosing Lokal while the local device is down asks for confirmation (REQ-4.5 Alternative Path 2)
    Given I am on the "/pantau-ai-agent" page
    And the local AI device is down
    When I select "Lokal (Ollama)" from "Provider AI"
    And I press "Simpan"
    Then I should see "Perangkat AI lokal sedang tidak aktif. Selama mode Lokal dipakai, panggilan akan diteruskan ke petugas. Lanjutkan?"
    And I should see "Provider AI berhasil diubah."

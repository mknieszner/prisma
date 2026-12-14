# Prisma Studio

Prisma Studio to platforma AI do tworzenia **animowanych szkoleń, warsztatów i prezentacji z polskim lektorem**.

W czacie opisujesz, co chcesz pokazać i komu. Prisma przygotowuje sceny, generuje ścieżkę audio i dodaje napisy. Oglądasz efekt w podglądzie i możesz poprosić o poprawki.

Gotowy pokaz możesz wysłać jako **plik ZIP**. Po rozpakowaniu odbiorca otwiera `START.html` w przeglądarce. Animacje, dźwięk i interaktywne elementy działają bez internetu, instalowania Prismy i logowania.

## [Obejrzyj przykłady w przeglądarce](https://mknieszner.github.io/prisma/)

- [GitHub Copilot w praktyce](https://mknieszner.github.io/prisma/#szkolenie) (2:30) to fragment szkolenia dla programistów JavaScript. Zobacz, jak odtworzyć wyścig żądań w wyszukiwarce, poprosić Copilota o poprawkę i sprawdzić ją w [testach](examples/copilot/search.test.mjs).
- [Ile kosztuje druga próba doręczenia?](https://mknieszner.github.io/prisma/#biznes) (5:00) to prezentacja dla zarządu fikcyjnej firmy kurierskiej. Pokazuje koszty ponownych doręczeń i proponuje pilotaż, który ma je ograniczyć.

## Jak przygotować własny warsztat

Wybierz **Nowa**, nadaj projektowi tytuł i w polu **Co chcesz pokazać?** opisz zadanie dla uczestników. Możesz dołączyć własne obrazy lub wzór graficzny.

> Przygotuj trzyminutowe ćwiczenie dla zespołu obsługi klienta. Pokaż wiadomość od klienta, którego przesyłka się spóźnia. Daj uczestnikom do wyboru dwie odpowiedzi. Po kliknięciu niech lektor wyjaśni, jak wybrana odpowiedź może wpłynąć na rozmowę. Na końcu pozwól wrócić do wyboru.

Obejrzyj wynik w podglądzie. W czacie możesz poprosić o zmianę jednej sceny, na przykład „W drugiej odpowiedzi podaj konkretną godzinę kontaktu z klientem”. Wybierz **Narracja**, żeby samodzielnie poprawić tekst lektora lub czas sceny. **Historia** pozwala wrócić do wcześniejszej wersji.

Gdy pokaz jest gotowy, wybierz **Eksportuj** i **Pobierz ZIP**.

## Jak uruchomić edytor

1. W wersji przenośnej dla Windows x64 uruchom `Uruchom.cmd`. Jeśli masz kod źródłowy, najpierw [przygotuj wersję przenośną](#budowanie-i-testy). Po zbudowaniu znajdziesz ją w `outputs/Prisma/`.
2. Edytor otworzy się w przeglądarce pod adresem [127.0.0.1:17841](http://127.0.0.1:17841/). Na początek możesz obejrzeć „Gdzie jest moja paczka?”. Pokaz ma cztery sceny, a w ostatniej możesz wrócić do mapy trasy.
3. Aby tworzyć z AI, otwórz **Ustawienia**, zaloguj się do GitHub Copilot lub użyj tokenu z uprawnieniem `Copilot Requests`. Wybierz model. Dostępne modele i poziomy rozumowania zależą od Twojego konta.

Bez połączenia z Copilotem możesz odtwarzać projekty, edytować sceny i nagrania, obrabiać obrazy, przeglądać historię i eksportować pokazy.

## Usuwanie prezentacji

Kliknij tytuł w górnym pasku. Na liście **Moje prezentacje** wybierz kosz przy właściwej nazwie i potwierdź przyciskiem **Usuń na stałe**. Usuniesz całą sesję, w tym rozmowę, historię wersji, obrazy i nagrania używane tylko w tej prezentacji. Pobrane archiwa ZIP i oryginały plików na Twoim urządzeniu pozostaną bez zmian.

Po usunięciu otwartej prezentacji Prisma otworzy ostatnio zmienioną spośród pozostałych. Jeśli lista jest pusta, możesz utworzyć prezentację albo otworzyć przykład. Przykład pojawia się automatycznie tylko przy pierwszym uruchomieniu nowej bazy.

## Model projektu

Edytor Angular działa w przeglądarce. Lokalna aplikacja Spring Boot obsługuje projekty, generowanie nagrań i komunikację z GitHub Copilot SDK.

Każdy zapis w bazie to kompletna migawka czterech wirtualnych plików. Narzędzia Copilota `read_file`, `write_files` i `edit_file` operują tylko na bieżącym projekcie. Można aktualizować cały zestaw w jednym wywołaniu lub zastąpić unikalny fragment tekstu. Źródła demonstracji znajdują się w `src/main/resources/demo`. Nowy projekt dostaje minimalny program z `blank`.

| Plik | Rola |
|---|---|
| `scene.html` | Zawartość elementu #root, w tym SVG, Canvas i elementy interaktywne |
| `scene.css` | Style pełnego kadru 16 na 9, zmienne --accent i --image-nazwa |
| `scene.js` | Inicjalizacja po załadowaniu HTML i funkcja render(f) |
| `show.json` | title, accent, assets oraz chapters z tytułem, narracją, minimalnym czasem seconds i ewentualnym pełnoekranowym image |

Wszystkie sceny żyją w jednym dokumencie. Silnik wywołuje `render(f)` przy odtwarzaniu, przewijaniu, pauzie i zmianie rozmiaru. Sekundy globalne wyznaczają `time` oraz `duration`. Scenę opisują `index` od zera, `chapter`, `localTime`, `chapterDuration` i `progress` od 0 do 1. Dostępne są też `playing`, `width` i `height`. Wyliczaj wynik wprost z czasu, żeby cofnięcie odtwarzało tę samą klatkę. Animacjami CSS steruje zegar pokazu. Do obsługi interakcji użyj przycisków lub atrybutu data-interactive. `prisma.goTo(i)` przechodzi do punktu osi czasu.

Obiekt `prisma` zawiera również `title`, `accent`, `chapters` i `image('nazwa')`. W show.json pole assets mapuje nazwę na identyfikator obrazu. Możesz użyć `<img data-image="nazwa">` lub `background-image:var(--image-nazwa)`. Obrazy użyte w pokazie są dołączane do eksportu po jednym egzemplarzu w media.js.

## Oglądanie i poprawianie prezentacji przez Copilota

Model sam dobiera moment, sposób i liczbę kontroli w trakcie rozmowy. Przykładowo możesz dołączyć obraz przez **Dołącz** i napisać „Potraktuj ten obraz jako wzorzec. Zachowaj jego rytm i kolory, ale użyj naszej treści. Popraw też przejście do drugiej sceny”. Samo pytanie o ocenę nie wymaga zmiany plików.

| Narzędzie | Wynik |
|---|---|
| `preview_scene` | Kadr 1280 × 720 w wybranym punkcie sceny, domyślnie w połowie |
| `preview_at` | Kadr w konkretnej sekundzie od początku pokazu |
| `preview_storyboard` | Zestawienie wszystkich lub wybranych scen z numerami i czasami |
| `preview_animation` | Od 2 do 12 próbek w jednym wywołaniu, również po obu stronach przejścia |
| `inspect_layout` | Wymiary i położenie elementów, możliwe nakładanie i ucięcie tekstu, także dla modeli bez obsługi obrazów |

Każde wywołanie korzysta z ostatniego zaakceptowanego stanu plików, także w trakcie poprawek. Model może ponownie obejrzeć efekt przed zakończeniem tej samej odpowiedzi. Studio nie dodaje wersji historii ani obrazów do biblioteki przy wykonywaniu tych kontroli. Pomiary DOM nie widzą treści rysowanej wewnątrz Canvas. Seria kadrów próbuje różne punkty osi czasu i nie gwarantuje płynności odtwarzania na urządzeniu odbiorcy.

Studio uruchamia przez Playwright osobną instancję Edge lub Chrome z tym samym odtwarzaczem i osią czasu co eksport. Przekazuje jej pliki w pamięci, z wyłączoną siecią i dźwiękiem. Nie fotografuje pulpitu, okna edytora ani kart użytkownika. Nieudostępnione zdjęcia zastępuje szarym polem przed renderowaniem. Wyniki trafiają do Copilota jako część rozmowy i mogą zwiększać zużycie limitu. Brak przeglądarki nie blokuje edycji plików. Oglądanie kadrów wymaga modelu obsługującego obrazy.

## Długie nagrania

Długość tekstu lektora, liczbę scen i ich czas wybierasz samodzielnie lub pozostawiasz modelowi. W polu **Narracja** możesz wkleić cały tekst. Minimalny czas równy 0 dopasowuje scenę do nagrania. Jeśli tekst jest dłuższy niż wskazany czas, scena trwa do końca nagrania.

Prisma nie narzuca limitu znaków narracji, długości wiadomości ani czasu oczekiwania na lektora. Długość prośby wysłanej do Copilota nadal zależy od możliwości wybranego modelu. Ręczna edycja narracji działa lokalnie i nie wymaga Copilota.

Piper czyta tekst porcjami. Przy dłuższej narracji powstaje kilka plików WAV, które odtwarzacz i eksport traktują jako jedną scenę. Podział nie zmienia tekstu, liczby scen ani animacji. Identyczne fragmenty są nagrywane tylko raz. Stop przerywa bieżącą pracę, zachowuje wpisany tekst w edytorze i usuwa niedokończony plik. Do zapisania kolejnej wersji potrzebne jest ukończenie nagrania. Godzina unikatowej narracji zajmuje około 159 MB przed kompresją. Przy bardzo długich projektach znaczenie mają dostępna pamięć i miejsce na dysku.

## Podgląd, zapis i dane

- Kod modelu działa w osobnym dokumencie HTML w ramce sandbox bez allow-same-origin. Polityka CSP blokuje połączenia fetch, obce zasoby, formularze i osadzanie kolejnych dokumentów. Kod nie jest uruchamiany przez JVM ani przez proces systemowy. Interaktywna treść nadal wykonuje JavaScript w przeglądarce. Nie uruchamiaj niezaufanych projektów. Wadliwy kod może obciążyć kartę.
- Edytor próbuje odtworzyć kilka klatek każdej sceny przed przyjęciem zmiany modelu. Po błędzie przesyła opis do narzędzia. Poprawny zapis całej tury tworzy jedną wersję. Próbne renderowanie nie weryfikuje układu wizualnego ani każdej możliwej interakcji.
- Głos Piper jest generowany lokalnie. Oś czasu uwzględnia rzeczywistą długość nagrania i minimalny czas podany w projekcie. Napisy są dopasowane proporcjonalnie. Zamknięcie procesu kończy sesję Copilota. H2 przechowuje pełne migawki, rozmowy i obrazy w katalogu data. Pliki nie są szyfrowane.
- Wysłanie polecenia przekazuje Copilotowi opis projektu, ostatnie wiadomości i udostępnione załączniki oraz umożliwia odczyt kodu projektu. W jednej wiadomości można załączyć do sześciu JPG, PNG lub WebP po 12 MB. Model ogląda podglądy do 1440 px. Ma dostęp do udostępnionych materiałów w kolejnych turach przez inspect_image. Narzędzie format_image tworzy kopię po zmianie kadru, kolorów, rozmiaru i formatu.
- Gdy konto udostępnia image_generation, asystent może przygotować wiele ilustracji na podstawie jednej prośby. Generowanie nie wymaga dodatkowego kliknięcia i może zużyć kredyty za każdą grafikę. Sprawdź uprawnienia do materiałów i metadane oryginałów przed ich udostępnieniem.
- Eksport zawiera START.html ze stanem pokazu, lokalny odtwarzacz, izolowaną scenę, obrazy, fonty i używane nagrania. Po rozpakowaniu otwórz START.html bez serwera. Autoryzacja, pozostałe projekty i rozmowy pozostają poza paczką.

## Budowanie i testy

Użyj JDK 21, Maven 3.9, Node.js 22.12+ albo 24 i PowerShell 7. Ustaw `JAVA_HOME`. Po pobraniu źródeł uruchom w katalogu projektu poniższe polecenia. Do przygotowania lektora potrzebny jest również Python z pip.

```powershell
./tools/install-voice.ps1
./tools/build.ps1 -Install
./tools/portable.ps1
./outputs/Prisma/Uruchom.cmd
```

W repozytorium są już nagrania demonstracji, fonty odtwarzacza z licencją oraz obraz WebP do testów. Polecenie `.runtime/voice/python/python.exe -I -X utf8 tools/seed.py` uruchamiaj po zmianie tekstu demonstracji. Do samej kompilacji i testów wystarczy `./tools/build.ps1 -Install`.

Katalogi `data/` i `outputs/Prisma/data/` zawierają osobne projekty wersji uruchomionej ze źródeł i wersji przenośnej. Git pomija oba katalogi. Przed usunięciem instalacji zabezpiecz swoje dane. Katalog `work/` służy do testów, a `.build/` do przechowywania plików pomocniczych procesu budowania.

Skrypt build uruchamia Angular i Maven wraz z testami. `mvn test` sprawdza m.in. narzędzia edycji plików, atomowy zapis, obrazy, kontrolę dostępu i archiwum. Opcjonalny parametr `-Dprisma.image.fixture=ścieżka` odtwarza zapisaną odpowiedź SDK bez generowania. Polecenie `mvn "-Dprisma.visual.test=true" test` sprawdza również działanie narzędzi podglądu w Edge lub Chrome, bez połączenia z Copilotem. Wersja przenośna zawiera prywatną kopię Node.js i Playwright Core. Skrypt pakujący pobiera tekst licencji Node.js dla zainstalowanej wersji do katalogu .build.

Test edytora w przeglądarce wymaga Chrome i nowej bazy testowej. Uruchom w pierwszym terminalu.

```powershell
java -jar target/prisma-studio.jar --server.port=17843 --studio.open=false --studio.home=./work/test-fresh
```

W drugim terminalu uruchom test odtwarzania i eksportu.

```powershell
Set-Location frontend
node check.mjs run
Expand-Archive ../work/Prisma-W-drodze.zip ../work/demo -Force
node check.mjs offline
```

## Galeria na GitHub Pages

GitHub Pages publikuje pliki z katalogu `docs` na gałęzi `main`. Oba pokazy powstały bezpośrednio w HTML, CSS i JavaScript jako przykłady możliwości Prismy. W galerii słychać dwa polskie głosy syntetyczne Microsoft. Marek prowadzi prezentację biznesową, a Zofia szkolenie z GitHub Copilot. Gotowe pliki MP3 są częścią strony. Lokalny edytor nadal używa Pipera. Dane firmy kurierskiej są fikcyjne. Strona działa niezależnie od edytora i nie wymaga logowania.

Kod wyszukiwarki i oba testy znajdziesz w [examples/copilot](examples/copilot). Aby uruchomić je lokalnie, w katalogu głównym repozytorium wykonaj `node --test examples/copilot/search.test.mjs` (Node.js 24).

Po zainstalowaniu zależności frontendu uruchom z katalogu głównego `node frontend/check-pages.mjs`. Test korzysta z Chrome i lokalnych plików. Aby sprawdzić opublikowaną stronę, ustaw wcześniej `$env:PAGES_URL = 'https://mknieszner.github.io/prisma/'`.

## Komponenty

[GitHub Copilot SDK](https://github.com/microsoft/copilot-sdk), [Piper](https://github.com/OHF-Voice/piper1-gpl), [głos Darkman](https://huggingface.co/rhasspy/piper-voices/tree/main/pl/pl_PL/darkman/medium), [Inter](https://github.com/rsms/inter), [Lucide](https://lucide.dev/). Teksty licencji fontu i bibliotek są dołączone do zasobów. Plik MODEL_CARD towarzyszy modelowi. Zestaw roboczy przeznaczony jest do lokalnej oceny POC. Przed redystrybucją sprawdź warunki licencji zależności, szczególnie Piper GPL-3.0-or-later.

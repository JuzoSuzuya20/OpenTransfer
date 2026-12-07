{{-- The pages a recipient may meet on a download before the archive of a share is ready: the
     look of the application, without the application. Texts: lang/{locale}/shares.php --}}
<!doctype html>
<html lang="{{ $locale }}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="dark light" />
  @yield('head')
  <title>@yield('title') – {{ $settings['application_name'] ?? 'OpenTransfer' }}</title>
  {{-- The light or dark choice of this browser, before anything shows (lib/theme), as in the application --}}
  <script src="/theme.js"></script>
  @vite('resources/js/status.js')
  @php($accentCss = \App\Support\Accents::css(\App\Support\Accents::chosen()))
  @if ($accentCss !== '')
  {{-- The main colour of the instance (Appearance), after the styles it overrides --}}
  <style id="ot-accent">{!! $accentCss !!}</style>
  @endif
</head>
<body class="status-page">
  {{-- The brand of the application (components/layout/BrandMark.vue): its logo, then its name as typed --}}
  <header class="status-brand">
    <span class="status-brand-mark">
      @if ($defaultLogo)
        <span class="brand-mark" aria-hidden="true"></span>
      @else
        <img class="brand-logo-img" src="/images/logo.png" alt="" width="28" height="28" />
      @endif
      <span class="brand-name">{{ $settings['application_name'] ?? 'OpenTransfer' }}</span>
    </span>
  </header>

  <main class="status-main" @yield('main-attributes')>
    <section class="ot-card status-card" aria-labelledby="status-title" data-waiting>
      <span class="status-icon @yield('icon-class')" aria-hidden="true">@yield('icon')</span>
      <h1 id="status-title">@yield('title')</h1>
      <p>@yield('text')</p>
      <div class="status-actions">@yield('actions')</div>
    </section>
    @hasSection('started-title')
    {{-- In place of the card above once the archive came as a download (lib/archiveWait) --}}
    <section class="ot-card status-card" aria-labelledby="status-started-title" role="status" data-started hidden>
      <span class="status-icon is-done" aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
      </span>
      <h1 id="status-started-title">@yield('started-title')</h1>
      <p>@yield('started-text')</p>
      <div class="status-actions"><button type="button" class="secondary" data-reload>@yield('started-action')</button></div>
    </section>
    @endif
  </main>
</body>
</html>

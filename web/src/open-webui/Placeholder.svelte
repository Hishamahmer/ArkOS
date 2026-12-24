<!-- Adapted from Open WebUI v0.6.5, chat/Placeholder.svelte. See LICENSE.txt. -->
<script>
    import Suggestions from './Suggestions.svelte';
    import MessageInput from './MessageInput.svelte';
    let {view} = $props();

    // Keep destinations stable. A draft is never submitted by picking a suggestion.
    const prompts = [
        {content:'ad demo software recording video', title:['Make a product ad','From a screen recording'],
            icon:'M4.5 4h15A2.5 2.5 0 0 1 22 6.5v9a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 15.5v-9A2.5 2.5 0 0 1 4.5 4ZM8 21h8m-4-3v3M10 8l5 3-5 3z'},
        {content:'generate image video audio voice music 3D', title:['Generate media','Image, video, audio or 3D'],
            icon:'M14 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h12a3 3 0 0 0 3-3v-8M3 16l4-4a2 2 0 0 1 3 0l3 3 2-2a2 2 0 0 1 3 0l3 3M19 2v6m-3-3h6M11 8a1 1 0 1 0-2 0 1 1 0 1 0 2 0'},
        {content:'style edit reel examples', title:['Remake an ad','From a reference video'],
            icon:'M3 9h18v9a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3ZM3 9l-.6-2.6a2 2 0 0 1 1.55-2.35L18 1.5a2 2 0 0 1 2.34 1.58L21 5.7ZM7 3.5l3 4.3m3.3-5.5 3 4.2M10 12.5l4.5 2.5-4.5 2.5Z'}
    ];
    const selectSuggestionPrompt = (p) => {
        if (p === prompts[0].content) return $view.openStudio();
        if (p === prompts[1].content) return $view.quick();
        return $view.remake();
    };
</script>

<div class="desk-home h-full overflow-y-auto bg-[var(--canvas)]">
    <div class={["desk-start", "ow-create", {"ow-expanded":$view.configured,"ow-gallery":$view.gallery}]}>
        <div class="home-heading">
            <h1>{$view.title || ($view.gallery ? 'What do you want to make?' : 'How can I help?')}</h1>
            {#if $view.gallery && !$view.configured}<p>A rough idea is enough. ArkOS picks the style, writes it, makes the pictures and the sound, and checks its own work.</p>{/if}
        </div>
        <div class="home-agent">
            <MessageInput {view}/>
            {#if !$view.configured && !$view.gallery}
                <Suggestions suggestionPrompts={[prompts[0],prompts[2],prompts[1]]}
                    onselect={selectSuggestionPrompt}/>
            {/if}
            <div data-ark="library"></div>
        </div>
    </div>
</div>

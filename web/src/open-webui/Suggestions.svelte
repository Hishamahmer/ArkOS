<!-- Open WebUI v0.6.5, chat/Suggestions.svelte. BSD-3-Clause, see LICENSE.txt. -->
<script>
    import Fuse from 'fuse.js';
    let {suggestionPrompts = [], inputValue = '', onselect} = $props();
    const fuseOptions = {
        keys: ['content', 'title'],
        threshold: 0.32,
        ignoreLocation: true
    };
    const fuse = $derived(new Fuse(suggestionPrompts, fuseOptions));
    const filteredPrompts = $derived.by(() => {
        if (inputValue.length > 40) return [];
        return inputValue.trim()
            ? fuse.search(inputValue.trim()).map((result) => result.item)
            : suggestionPrompts;
    });
</script>

{#if filteredPrompts.length > 0}
    <nav aria-label="Start a project" class="ow-suggestions">
        {#each filteredPrompts as prompt (prompt.id || prompt.content)}
            <button type="button" aria-label={prompt.title[0]} aria-expanded={prompt.expanded}
                onclick={() => onselect(prompt.content)}>
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
                    stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">
                    <path d={prompt.icon}/>
                </svg>
                <span><strong>{prompt.title[0]}</strong><small>{prompt.title[1]}</small></span>
                <svg class="ow-next" width="16" height="16" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>
            </button>
        {/each}
    </nav>
{/if}

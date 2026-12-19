<!-- Open WebUI v0.6.5, adapted from chat/Messages.svelte. The desktop store has
     already resolved the active branch. Only its most recent turns need DOM nodes. -->
<script>
    import {onMount, tick} from 'svelte';
    let {view} = $props();
    let element, content;
    let messagesCount = $state(20);
    let messagesLoading = $state(false);
    let autoScroll = $state(true);
    let lastTop = 0;

    // Keep a stable first row when new turns stream into this thread.
    let first = $state(null);
    let ids = $derived($view.ids);
    let fallback = $derived(Math.max(0, ids.length - messagesCount));
    let start = $derived(first !== null && ids.includes(first) ? ids.indexOf(first) : fallback);
    let messages = $derived(ids.slice(start));
    $effect.pre(() => {
        if (ids.length && (first === null || !ids.includes(first))) first = ids[fallback];
    });

    export function scrollToBottom() {
        autoScroll = true;
        if (element) {
            element.scrollTop = element.scrollHeight;
            lastTop = element.scrollTop;
        }
    }
    const loadMoreMessages = async () => {
        if (messagesLoading || !start) return;
        messagesLoading = true;
        autoScroll = false;
        const oldHeight = element.scrollHeight;
        const oldTop = element.scrollTop;
        messagesCount = messages.length + 20;
        first = $view.ids[Math.max(0, $view.ids.length - messagesCount)];
        await tick();
        // The host attaches each message body after the keyed rows exist.
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (element) {
            element.scrollTop = oldTop + element.scrollHeight - oldHeight;
            lastTop = element.scrollTop;
        }
        messagesLoading = false;
    };
    function track() {
        if (!element.clientHeight || messagesLoading) return;
        const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 32;
        if (atBottom || element.scrollTop < lastTop) autoScroll = atBottom;
        lastTop = element.scrollTop;
        if (start && element.scrollTop < 36 && !autoScroll) loadMoreMessages();
    }
    onMount(() => {
        const observer = new ResizeObserver(() => {
            if (autoScroll && element?.clientHeight) scrollToBottom();
        });
        observer.observe(element);
        observer.observe(content,{box:'border-box'});
        return () => observer.disconnect();
    });
</script>

<div id="messages-container" class="desk-stream flex-1 overflow-y-auto px-6 py-6"
    role="log" aria-label="Conversation" bind:this={element} onscroll={track}>
    <div bind:this={content} class="mx-auto">
        {#if start}
            <button class="ow-older" disabled={messagesLoading} onclick={loadMoreMessages}>Show earlier messages</button>
        {/if}
        {#each messages as id (id)}
            <div class="ow-message" data-ark-message={id}></div>
        {/each}
        <div data-ark="progress"></div>
    </div>
</div>
{#if !autoScroll}
    <button class="ow-latest" onclick={scrollToBottom} aria-label="Jump to latest" title="Jump to latest">
        <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" aria-hidden="true">
            <path d="M12 4v16m-7-7 7 7 7-7"/>
        </svg>
    </button>
{/if}

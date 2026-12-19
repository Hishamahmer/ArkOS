<!-- Open WebUI v0.6.5, adapted chat shell. See LICENSE.txt. -->
<script>
    import Placeholder from './Placeholder.svelte';
    import MessageInput from './MessageInput.svelte';
    import Messages from './Messages.svelte';

    // ArkOS owns persistent threads and generation. This component only needs
    // the current view and the callbacks for the signed-in desktop profile.
    let {view} = $props();
    let history = $state();
    let dragged = $state(false);
    export function jump() { history?.scrollToBottom(); }
    function onDragOver(e) {
        if (!e.dataTransfer?.types?.includes('Files')) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = $view.preparing ? 'none' : 'copy';
        dragged = !$view.preparing;
    }
    function onDragLeave(e) {
        if (!e.currentTarget.contains(e.relatedTarget)) dragged = false;
    }
    function onDrop(e) {
        dragged = false;
        if (!e.dataTransfer?.files?.length) return;
        e.preventDefault();
        if (!$view.preparing) $view.upload(e.dataTransfer.files);
    }
</script>

<div id="chat-container" role="region" aria-label="Chat" class="ow-chat" ondragover={onDragOver} ondragleave={onDragLeave} ondrop={onDrop}>
    {#if $view.home}
        <Placeholder {view}/>
    {:else}
        <div data-ark="header"></div>
        <Messages {view} bind:this={history}/>
        <div class="ow-dock relative">
            <div class="mx-auto"><MessageInput {view}/></div>
        </div>
    {/if}
    {#if dragged}<div class="ow-drop" role="status">Drop files to attach them to your message</div>{/if}
</div>

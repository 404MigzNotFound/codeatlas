const vscode=require('vscode');
exports.activate=context=>{
  async function open(withFile){
    const document=vscode.window.activeTextEditor?.document;
    if(withFile&&(!document||!vscode.workspace.getWorkspaceFolder(document.uri))){
      return vscode.window.showInformationMessage('Open a file inside a workspace folder first.');
    }
    const repo=await vscode.window.showInputBox({
      title:'Map a public GitHub repository',
      prompt:'Enter owner/repository. CodeAtlas requests public data from GitHub.',
      value:context.workspaceState.get('repo',''),
      validateInput:s=>/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(s)?null:'Use owner/repository.'
    });
    if(!repo)return;
    const params=new URLSearchParams({repo});
    if(withFile){
      const path=await vscode.window.showInputBox({
        title:'Confirm the public repository path to include in the browser link',
        value:vscode.workspace.asRelativePath(document.uri,false).replaceAll('\\','/')
      });
      if(!path)return;
      params.set('file',path);
    }
    await context.workspaceState.update('repo',repo);
    const url='https://404migznotfound.github.io/codeatlas/#'+params;
    await vscode.env.openExternal(vscode.Uri.parse(url));
  }
  for(const [name,file] of [['codeatlas.open',false],['codeatlas.file',true]])
    context.subscriptions.push(vscode.commands.registerCommand(name,()=>open(file)));
};

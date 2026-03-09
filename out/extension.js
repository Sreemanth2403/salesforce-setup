"use strict";
// extension.ts — Salesforce Setup SIID Extension
// Handles the siid://ConscendoTechInc.salesforce-setup/authorize URI that is
// triggered by the companion Chrome extension.
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const child_process_1 = require("child_process");
const path = __importStar(require("path"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
// ─── Output channel (singleton) ───────────────────────────────────────────────
let outputChannel;
function getOutputChannel() {
    if (!outputChannel) {
        outputChannel = vscode.window.createOutputChannel('Salesforce Setup');
    }
    return outputChannel;
}
// ─── Activation ───────────────────────────────────────────────────────────────
function activate(context) {
    const channel = getOutputChannel();
    channel.appendLine('🔌 Salesforce Setup extension activated');
    // ── URI handler ──────────────────────────────────────────────────────────
    // Receives: siid://ConscendoTechInc.salesforce-setup/authorize?...
    const uriHandler = vscode.window.registerUriHandler({
        handleUri: async (uri) => {
            channel.appendLine(`\n📩 URI received: ${uri.toString()}`);
            console.log(`\n📩 URI received: ${uri.toString()}`);
            if (uri.path === '/authorize') {
                await handleAuthorization(uri);
            }
            else {
                channel.appendLine(`⚠️ Unknown URI path: ${uri.path}`);
            }
        }
    });
    // ── Commands ─────────────────────────────────────────────────────────────
    const authorizeCmd = vscode.commands.registerCommand('salesforce-setup.authorize', async () => {
        channel.show();
        channel.appendLine('\n💡 Waiting for authorization request from browser...');
        channel.appendLine('Click the SIID icon on any Salesforce page to start.');
        vscode.window.showInformationMessage('Salesforce Setup: Click the SIID icon on any Salesforce page to authorize an org.');
    });
    const statusCmd = vscode.commands.registerCommand('salesforce-setup.showStatus', () => {
        showStatus(channel);
    });
    const openProjectCmd = vscode.commands.registerCommand('salesforce-setup.openProject', async () => {
        await openProjectFolder();
    });
    const retrieveCmd = vscode.commands.registerCommand('salesforce-setup.retrieveMetadata', async () => {
        await retrieveMetadataInteractive(channel);
    });
    const setDirCmd = vscode.commands.registerCommand('salesforce-setup.setProjectsDirectory', async () => {
        await setProjectsDirectory();
    });
    const refreshCmd = vscode.commands.registerCommand('salesforce-setup.refreshView', () => {
        channel.appendLine('View refreshed.');
    });
    context.subscriptions.push(uriHandler, authorizeCmd, statusCmd, openProjectCmd, retrieveCmd, setDirCmd, refreshCmd);
    // ── Status bar ───────────────────────────────────────────────────────────
    const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    statusBar.text = '$(cloud) SF Setup';
    statusBar.tooltip = 'Salesforce Setup — click to show status';
    statusBar.command = 'salesforce-setup.showStatus';
    statusBar.show();
    context.subscriptions.push(statusBar);
    vscode.window.showInformationMessage('☁️ Salesforce Setup is ready. Click the SIID connector icon on any Salesforce page.');
}
// ─── URI authorization handler ────────────────────────────────────────────────
async function handleAuthorization(uri) {
    const channel = getOutputChannel();
    channel.show();
    try {
        channel.appendLine('\n' + '='.repeat(60));
        channel.appendLine('🚀 SALESFORCE SETUP — STARTING');
        channel.appendLine('='.repeat(60));
        channel.appendLine(`📋 Full URI: ${uri.toString()}`);
        channel.appendLine(`📋 URI Path: ${uri.path}`);
        channel.appendLine(`📋 URI Query: ${uri.query}`);
        // Parse query parameters sent by the Chrome extension
        const params = new URLSearchParams(uri.query);
        const instanceUrl = params.get('instanceUrl');
        const accessToken = params.get('accessToken');
        const alias = params.get('alias') || 'myorg';
        const projectName = params.get('projectName') || `${alias}-project`;
        const autoRetrieve = params.get('retrieve') !== 'false';
        channel.appendLine('\n📊 Parsed Parameters:');
        channel.appendLine(`   ✓ Instance URL:  ${instanceUrl || '❌ MISSING'}`);
        channel.appendLine(`   ✓ Access Token:  ${accessToken ? `✅ Present (${accessToken.length} chars)` : '❌ MISSING'}`);
        channel.appendLine(`   ✓ Alias:         ${alias}`);
        channel.appendLine(`   ✓ Project Name:  ${projectName}`);
        channel.appendLine(`   ✓ Auto Retrieve: ${autoRetrieve}`);
        // Validate required fields
        if (!instanceUrl || !accessToken) {
            const missing = [!instanceUrl && 'instanceUrl', !accessToken && 'accessToken']
                .filter(Boolean).join(', ');
            const msg = `Missing required parameters: ${missing}`;
            channel.appendLine(`\n❌ ERROR: ${msg}`);
            channel.appendLine('\n🔍 Troubleshooting:');
            channel.appendLine('   1. Make sure you are logged into Salesforce');
            channel.appendLine('   2. Refresh the Salesforce page and try again');
            channel.appendLine('   3. Check the browser console (F12) for errors');
            channel.appendLine('   4. Ensure the Chrome extension has cookie permissions');
            vscode.window.showErrorMessage(`Salesforce Setup: ${msg}`, 'View Output').then(sel => sel === 'View Output' && channel.show());
            return;
        }
        // Run all setup steps with a progress indicator
        await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `Salesforce Setup: ${alias}`,
            cancellable: false
        }, async (progress) => {
            // Step 1 — Project path
            channel.appendLine('\n📁 Step 1/5: Determining project location...');
            progress.report({ message: 'Determining project location...', increment: 10 });
            const projectPath = await getOrCreateProjectPath(alias, projectName, channel);
            channel.appendLine(`   ✓ Project path: ${projectPath}`);
            // Step 2 — Authorize org
            channel.appendLine('\n🔐 Step 2/5: Authorizing org...');
            progress.report({ message: 'Authorizing org...', increment: 20 });
            await authorizeOrg(instanceUrl, accessToken, alias, projectPath, channel);
            // Step 3 — Set default org
            channel.appendLine('\n⚙️ Step 3/5: Configuring project...');
            progress.report({ message: 'Configuring project...', increment: 20 });
            await setDefaultOrg(alias, projectPath, channel);
            // Step 4 — Retrieve metadata (optional)
            if (autoRetrieve) {
                channel.appendLine('\n📥 Step 4/5: Retrieving metadata...');
                progress.report({ message: 'Retrieving metadata (this may take a while)...', increment: 20 });
                await retrieveMetadata(alias, projectPath, channel);
            }
            else {
                channel.appendLine('\n⏭️ Step 4/5: Skipping metadata retrieval (disabled)');
                progress.report({ increment: 20 });
            }
            // Step 5 — Open project
            channel.appendLine('\n📂 Step 5/5: Opening project...');
            progress.report({ message: 'Opening project...', increment: 20 });
            await openProject(projectPath, channel);
            progress.report({ message: 'Complete!', increment: 10 });
        });
        channel.appendLine('\n' + '='.repeat(60));
        channel.appendLine('✅ SUCCESS! Org is ready to use!');
        channel.appendLine('='.repeat(60));
        channel.appendLine(`   Org Alias:    ${alias}`);
        channel.appendLine(`   Instance:     ${instanceUrl}`);
        channel.appendLine(`   Project:      ${projectName}`);
        channel.appendLine('\n💡 You can now start developing in SIID!');
        vscode.window.showInformationMessage(`✅ Org "${alias}" is ready!`, 'Open Terminal').then(sel => {
            if (sel === 'Open Terminal') {
                vscode.commands.executeCommand('workbench.action.terminal.new');
            }
        });
    }
    catch (error) {
        const err = error;
        channel.appendLine('\n' + '='.repeat(60));
        channel.appendLine('❌ ERROR OCCURRED');
        channel.appendLine('='.repeat(60));
        channel.appendLine(`Error: ${err.message}`);
        channel.appendLine(`Stack: ${err.stack}`);
        console.error('[salesforce-setup] Authorization error:', err);
        vscode.window.showErrorMessage(`Salesforce Setup: ${err.message}`, 'View Output').then(sel => sel === 'View Output' && channel.show());
    }
}
// ─── Project path ─────────────────────────────────────────────────────────────
async function getOrCreateProjectPath(alias, projectName, channel) {
    const config = vscode.workspace.getConfiguration('salesforce-setup');
    let baseDir = config.get('projectsDirectory') || '';
    if (!baseDir) {
        baseDir = path.join(os.homedir(), 'salesforce-projects');
        channel.appendLine(`   Using default directory: ${baseDir}`);
    }
    else {
        channel.appendLine(`   Using configured directory: ${baseDir}`);
    }
    // Expand leading ~
    if (baseDir.startsWith('~')) {
        baseDir = baseDir.replace('~', os.homedir());
    }
    channel.appendLine(`   📝 Project name from browser: ${projectName}`);
    const projectPath = path.join(baseDir, projectName);
    if (fs.existsSync(projectPath)) {
        channel.appendLine(`   ℹ️ Project already exists: ${projectPath}`);
        channel.appendLine(`   ⚠️ Using existing project — files may be updated`);
        return projectPath;
    }
    // Create base directory if needed
    if (!fs.existsSync(baseDir)) {
        fs.mkdirSync(baseDir, { recursive: true });
        channel.appendLine(`   ✓ Created base directory: ${baseDir}`);
    }
    channel.appendLine(`   Creating new SFDX project...`);
    await runCommand(`sf project generate --name "${projectName}" --output-dir "${baseDir}"`, baseDir);
    channel.appendLine(`   ✓ Project created successfully`);
    return projectPath;
}
// ─── Org authorization ────────────────────────────────────────────────────────
async function authorizeOrg(instanceUrl, accessToken, alias, projectPath, channel) {
    try {
        channel.appendLine(`   Writing auth files directly...`);
        await createAuthFileDirect(instanceUrl, accessToken, alias, channel);
        channel.appendLine(`   ✓ Authorized org: ${alias}`);
        channel.appendLine(`   ✓ Instance: ${instanceUrl}`);
    }
    catch (error) {
        const err = error;
        channel.appendLine(`   ❌ Authorization failed: ${err.message}`);
        throw new Error(`Authorization failed: ${err.message}`);
    }
}
async function createAuthFileDirect(instanceUrl, accessToken, alias, channel) {
    try {
        const sfDir = path.join(os.homedir(), '.sf');
        const sfdxDir = path.join(os.homedir(), '.sfdx');
        for (const dir of [sfDir, sfdxDir]) {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
                channel.appendLine(`   ✓ Created ${path.basename(dir)} directory`);
            }
        }
        const hostname = new URL(instanceUrl).hostname;
        const username = `user@${hostname}`;
        const authData = {
            accessToken,
            instanceUrl,
            loginUrl: instanceUrl,
            orgId: 'unknown',
            username,
            clientId: 'PlatformCLI',
            isDevHub: false,
            devHubUsername: undefined
        };
        for (const dir of [sfDir, sfdxDir]) {
            await createAliasFile(dir, alias, username, channel);
            await createAuthFile(dir, username, authData, channel);
        }
        // Verify connectivity (non-fatal if it fails)
        try {
            const result = await runCommand(`sf org display --target-org ${alias} --json`, os.homedir());
            const data = JSON.parse(result);
            if (data.status === 0) {
                channel.appendLine(`   ✓ Verified org connection`);
                if (data.result?.username)
                    channel.appendLine(`   ✓ Username: ${data.result.username}`);
                if (data.result?.id)
                    channel.appendLine(`   ✓ Org ID: ${data.result.id}`);
            }
        }
        catch (verifyErr) {
            const err = verifyErr;
            channel.appendLine(`   ⚠️ Could not verify org (this is OK): ${err.message}`);
            channel.appendLine(`   ℹ️ Auth files created — org should still be usable`);
        }
    }
    catch (error) {
        const err = error;
        throw new Error(`Failed to write auth files: ${err.message}`);
    }
}
async function createAliasFile(dir, alias, username, channel) {
    const filePath = path.join(dir, 'alias.json');
    let data = { orgs: {} };
    if (fs.existsSync(filePath)) {
        try {
            const raw = fs.readFileSync(filePath, 'utf8');
            data = JSON.parse(raw);
            if (!data.orgs)
                data.orgs = {};
        }
        catch (e) {
            const err = e;
            channel.appendLine(`   ⚠️ Could not read existing alias file: ${err.message}`);
        }
    }
    data.orgs[alias] = username;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    channel.appendLine(`   ✓ Alias written in ${path.basename(dir)}: ${alias} → ${username}`);
}
async function createAuthFile(dir, username, authData, channel) {
    const filePath = path.join(dir, `${username}.json`);
    fs.writeFileSync(filePath, JSON.stringify(authData, null, 2), 'utf8');
    channel.appendLine(`   ✓ Auth file written in ${path.basename(dir)}: ${username}.json`);
}
// ─── Post-auth steps ──────────────────────────────────────────────────────────
async function setDefaultOrg(alias, projectPath, channel) {
    const cmd = `sf config set target-org=${alias}`;
    channel.appendLine(`   Running: ${cmd}`);
    try {
        await runCommand(cmd, projectPath);
        channel.appendLine(`   ✓ Default org set to: ${alias}`);
    }
    catch (error) {
        const err = error;
        channel.appendLine(`   ⚠️ Could not set default org: ${err.message}`);
        // Non-fatal — continue
    }
}
async function retrieveMetadata(alias, projectPath, channel) {
    channel.appendLine(`   Retrieving metadata types from ${alias}...`);
    channel.appendLine(`   This may take several minutes depending on org size.`);
    try {
        // First try a targeted retrieve of common metadata types
        const retrieveCmd = `sf project retrieve start ` +
            `--metadata ApexClass ApexTrigger AuraDefinitionBundle LightningComponentBundle ` +
            `ApexPage CustomObject CustomTab CustomApplication PermissionSet Layout ` +
            `StaticResource Flow ` +
            `--target-org ${alias}`;
        channel.appendLine(`   Running: sf project retrieve start (common types)`);
        await runCommand(retrieveCmd, projectPath, true);
        channel.appendLine(`   ✓ Metadata retrieved successfully`);
    }
    catch (error) {
        const err = error;
        channel.appendLine(`   ⚠️ Metadata retrieval completed with warnings: ${err.message}`);
        // Partial retrieval is acceptable — don't throw
    }
}
async function openProject(projectPath, channel) {
    try {
        const uri = vscode.Uri.file(projectPath);
        channel.appendLine(`   Opening folder: ${projectPath}`);
        await vscode.commands.executeCommand('vscode.openFolder', uri, false);
        channel.appendLine(`   ✓ Project opened in SIID`);
    }
    catch (error) {
        const err = error;
        channel.appendLine(`   ⚠️ Could not open folder automatically: ${err.message}`);
        channel.appendLine(`   You can open it manually: ${projectPath}`);
    }
}
// ─── Interactive commands ─────────────────────────────────────────────────────
function showStatus(channel) {
    const config = vscode.workspace.getConfiguration('salesforce-setup');
    channel.show();
    channel.appendLine('\n── Salesforce Setup Status ──────────────────────────');
    channel.appendLine(`Projects directory:   ${config.get('projectsDirectory') || path.join(os.homedir(), 'salesforce-projects')}`);
    channel.appendLine(`Auto-retrieve:        ${config.get('autoRetrieveMetadata')}`);
    channel.appendLine(`Debug logging:        ${config.get('enableDebugLogging')}`);
    channel.appendLine('─────────────────────────────────────────────────────\n');
    vscode.window.showInformationMessage('Salesforce Setup status written to the output channel.');
}
async function openProjectFolder() {
    const config = vscode.workspace.getConfiguration('salesforce-setup');
    let baseDir = config.get('projectsDirectory') || path.join(os.homedir(), 'salesforce-projects');
    if (baseDir.startsWith('~'))
        baseDir = baseDir.replace('~', os.homedir());
    await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(baseDir));
}
async function retrieveMetadataInteractive(channel) {
    const alias = await vscode.window.showInputBox({
        prompt: 'Enter the org alias to retrieve metadata from',
        placeHolder: 'e.g. myorg'
    });
    if (!alias)
        return;
    const config = vscode.workspace.getConfiguration('salesforce-setup');
    let baseDir = config.get('projectsDirectory') || path.join(os.homedir(), 'salesforce-projects');
    if (baseDir.startsWith('~'))
        baseDir = baseDir.replace('~', os.homedir());
    await retrieveMetadata(alias, baseDir, channel);
}
async function setProjectsDirectory() {
    const uri = await vscode.window.showOpenDialog({
        canSelectFiles: false,
        canSelectFolders: true,
        canSelectMany: false,
        openLabel: 'Select Projects Directory'
    });
    if (uri?.[0]) {
        await vscode.workspace
            .getConfiguration('salesforce-setup')
            .update('projectsDirectory', uri[0].fsPath, vscode.ConfigurationTarget.Global);
        vscode.window.showInformationMessage(`Salesforce Setup: Projects directory set to "${uri[0].fsPath}"`);
    }
}
// ─── Command runner ───────────────────────────────────────────────────────────
function runCommand(command, cwd, streamOutput = false) {
    const channel = getOutputChannel();
    return new Promise((resolve, reject) => {
        const child = (0, child_process_1.exec)(command, {
            cwd,
            shell: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh',
            maxBuffer: 10 * 1024 * 1024 // 10 MB
        }, (error, stdout, stderr) => {
            if (error) {
                if (stderr && !stdout)
                    reject(new Error(stderr));
                else if (stdout)
                    resolve(stdout); // warnings only — treat as success
                else
                    reject(new Error(error.message));
                return;
            }
            resolve(stdout);
        });
        if (streamOutput) {
            child.stdout?.on('data', (d) => channel.append(d.toString()));
            child.stderr?.on('data', (d) => channel.append(d.toString()));
        }
    });
}
// ─── Deactivation ─────────────────────────────────────────────────────────────
function deactivate() {
    if (outputChannel)
        outputChannel.dispose();
}
//# sourceMappingURL=extension.js.map
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  // Start the development server
  const { exec } = require('child_process');
  const devServer = exec('npm run dev', {
    cwd: '/work/repo',
  });

  // Wait for the server to start
  await new Promise(resolve => {
    devServer.stdout.on('data', (data) => {
      console.log(data.toString());
      if (data.toString().includes('Ready') || data.toString().includes('localhost:3000')) {
        resolve();
      }
    });
  });

  // Open the browser
  const browser = await chromium.launch();
  
  // Create output directory
  const fs = require('fs');
  const outputDir = '/work/out/shots';
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Desktop screenshot
  const desktopPage = await browser.newPage();
  await desktopPage.setViewportSize({ width: 1440, height: 900 });
  await desktopPage.goto('http://localhost:3000/notifications');
  await desktopPage.waitForTimeout(3000); // Wait for content to load
  await desktopPage.screenshot({ 
    path: path.join(outputDir, 'desktop-1.png'),
    fullPage: true 
  });
  await desktopPage.close();

  // Mobile screenshot
  const mobilePage = await browser.newPage();
  await mobilePage.setViewportSize({ width: 390, height: 844 });
  await mobilePage.goto('http://localhost:3000/notifications');
  await mobilePage.waitForTimeout(3000); // Wait for content to load
  await mobilePage.screenshot({ 
    path: path.join(outputDir, 'mobile-1.png'),
    fullPage: true 
  });
  await mobilePage.close();

  await browser.close();

  // Kill the dev server
  devServer.kill();

  console.log('Screenshots taken successfully!');
})();
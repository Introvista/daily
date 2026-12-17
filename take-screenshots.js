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
  await desktopPage.goto('http://localhost:3000/settings');
  await desktopPage.waitForTimeout(3000); // Wait for content to load
  await desktopPage.screenshot({ 
    path: path.join(outputDir, 'desktop-1.png'),
    fullPage: true 
  });
  await desktopPage.close();

  // Mobile screenshot
  const mobilePage = await browser.newPage();
  await mobilePage.setViewportSize({ width: 390, height: 844 });
  await mobilePage.goto('http://localhost:3000/settings');
  await mobilePage.waitForTimeout(3000); // Wait for content to load
  await mobilePage.screenshot({ 
    path: path.join(outputDir, 'mobile-1.png'),
    fullPage: true 
  });
  await mobilePage.close();

  // Desktop screenshot after clicking test notification button
  const desktopPage2 = await browser.newPage();
  await desktopPage2.setViewportSize({ width: 1440, height: 900 });
  await desktopPage2.goto('http://localhost:3000/settings');
  await desktopPage2.waitForTimeout(3000); // Wait for content to load
  
  // Click the test notification button
  const testButton = await desktopPage2.locator('button:has-text("測試通知")').first();
  await testButton.click();
  await desktopPage2.waitForTimeout(2000); // Wait for the sending state
  
  await desktopPage2.screenshot({ 
    path: path.join(outputDir, 'desktop-2.png'),
    fullPage: true 
  });
  await desktopPage2.close();

  // Mobile screenshot after clicking test notification button
  const mobilePage2 = await browser.newPage();
  await mobilePage2.setViewportSize({ width: 390, height: 844 });
  await mobilePage2.goto('http://localhost:3000/settings');
  await mobilePage2.waitForTimeout(3000); // Wait for content to load
  
  // Click the test notification button
  const testButton2 = await mobilePage2.locator('button:has-text("測試通知")').first();
  await testButton2.click();
  await mobilePage2.waitForTimeout(2000); // Wait for the sending state
  
  await mobilePage2.screenshot({ 
    path: path.join(outputDir, 'mobile-2.png'),
    fullPage: true 
  });
  await mobilePage2.close();

  await browser.close();

  // Kill the dev server
  devServer.kill();

  console.log('Screenshots taken successfully!');
})();